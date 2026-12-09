using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Services;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Application.Infrastructure.Services;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.UpdateExercise;

/// <summary>
/// Updates a custom exercise. Only the owning trainer can edit.
/// Uses optimistic concurrency — the client must supply the current Version and it is bumped on each write.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="blobStorage">Blob storage service, used to validate uploaded media URLs.</param>
/// <param name="copier">Resolves the owner's workouts and copies the exercise into other coaches' workouts and sessions.</param>
/// <param name="sessionCopier">Resolves the owner's sessions that hold the exercise.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class UpdateExerciseEndpoint(
    IMongoContext mongo,
    IBlobStorageService blobStorage,
    IExerciseWorkoutCopier copier,
    IExerciseSessionCopier sessionCopier)
    : Endpoint<UpdateExerciseRequest, ExerciseSummary>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/exercises/{ExerciseId}");
        Roles(AppRoles.Trainer, AppRoles.Admin);
        Summary(s =>
        {
            s.Summary = "Update custom exercise";
            s.Description = "Updates a custom exercise. Only the trainer who created it can edit. " +
                            "Changing a Shared exercise to Mine gives other coaches' workouts and sessions a copy and moves their Public ones to Private; " +
                            "the caller's own Public workouts and sessions that use it need a PublicWorkoutResolution. " +
                            "Uses optimistic concurrency via the Version field. Full replace: a null VideoUrl or ThumbnailUrl removes it.";
            s.Response<ExerciseSummary>(StatusCodes.Status200OK, "Updated exercise");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest,
                "Invalid request, invalid media URL, system exercise, or exercise not owned by the caller");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "Caller role may not update exercises");
            s.Response(StatusCodes.Status404NotFound, "Exercise not found, or not visible to the caller");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Stale Version (EXERCISE_VERSION_CONFLICT), a workout or session changed while its exercise was being removed (WORKOUT_TEMPLATE_VERSION_CONFLICT, SESSION_TEMPLATE_VERSION_CONFLICT), or the exercise becomes private while the caller's Public workouts or sessions use it and no PublicWorkoutResolution was sent (EXERCISE_USED_IN_PUBLIC_WORKOUT, with publicWorkouts, publicSessions and the offered resolutions)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateExerciseRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var trainerId = scope.UserId;

        var filter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true);

        using var cursor = await mongo.Exercises.FindAsync(filter, cancellationToken: ct);
        var exercise = await cursor.FirstOrDefaultAsync(ct);

        if (exercise is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (scope.HidesExercise(exercise))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (!scope.SystemOnly && exercise.Visibility == ExerciseVisibility.System)
        {
            this.ThrowErrorWithCode(ErrorCodes.SystemExercise, "System exercises cannot be modified.");
            return;
        }

        if (!scope.SystemOnly && exercise.TrainerId != trainerId)
        {
            this.ThrowErrorWithCode(ErrorCodes.ExerciseNotOwned, "You can only edit your own custom exercises.");
            return;
        }

        var videoUrl = ResolveVideoUrl(req, exercise);
        var thumbnailUrl = ResolveThumbnailUrl(req, exercise);

        // Early optimistic concurrency check (in-memory, before the DB write)
        if (exercise.Version != req.Version)
        {
            await this.SendProblemAsync(409, ErrorCodes.ExerciseVersionConflict,
                "Version conflict. The exercise was modified by another request.", ct);
            return;
        }

        var becomesPrivate = !scope.SystemOnly
            && exercise.Visibility != ExerciseVisibility.Mine
            && req.Visibility == ExerciseVisibility.Mine;

        // Resolved before the exercise write so the owner's Public workouts and sessions never hold a
        // Mine exercise; a resend after a lost exercise write finds them already resolved.
        if (becomesPrivate && !await TryResolveOwnPublicContentAsync(req, exercise, trainerId, ct))
        {
            return;
        }

        var localizedNames = (!string.IsNullOrWhiteSpace(req.NameEn) || !string.IsNullOrWhiteSpace(req.NameCs) || !string.IsNullOrWhiteSpace(req.NameDe))
            ? new LocalizedNames
            {
                En = req.NameEn?.Trim(),
                Cs = req.NameCs?.Trim(),
                De = req.NameDe?.Trim(),
            }
            : null;

        var newVersion = exercise.Version + 1;

        // Version-guarded update: filter includes current version to prevent concurrent writes.
        //
        // Legacy documents (created before optimistic concurrency was added) have no
        // "version" field stored in BSON. The MongoDB.Driver deserializes them using the
        // C# property initializer (= 1), so clients receive Version = 1. However,
        // Eq(version, 1) does NOT match a field-absent BSON document — the equality
        // filter requires the field to exist. To allow the first write on legacy docs
        // to succeed, the filter also matches when: (a) the field is absent AND
        // (b) req.Version == 1 (the only value a client can receive for a legacy doc).
        // After this first write the version field is stored and all subsequent writes
        // use normal CAS (clause (a) is never true again for this document).
        var normalVersionMatch = Builders<Exercise>.Filter.Eq(e => e.Version, req.Version);
        var legacyFieldAbsent = req.Version == 1
            ? Builders<Exercise>.Filter.Not(Builders<Exercise>.Filter.Exists(e => e.Version))
            : null;
        var versionClause = legacyFieldAbsent is not null
            ? Builders<Exercise>.Filter.Or(normalVersionMatch, legacyFieldAbsent)
            : normalVersionMatch;

        var versionFilter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & versionClause;

        var update = Builders<Exercise>.Update
            .Set(e => e.Name, req.Name.Trim())
            .Set(e => e.LocalizedNames, localizedNames)
            .Set(e => e.Description, req.Description?.Trim())
            .Set(e => e.MainMuscles, req.MainMuscles)
            .Set(e => e.AlsoWorkedMuscles, req.AlsoWorkedMuscles)
            .Set(e => e.Equipment, req.Equipment)
            .Set(e => e.Category, req.Category)
            .Set(e => e.Difficulty, req.Difficulty)
            .Set(e => e.InstructionSteps, req.InstructionSteps.Select(step => step.Trim()).ToList())
            .Set(e => e.Visibility, scope.SystemOnly ? ExerciseVisibility.System : req.Visibility)
            .Set(e => e.VideoUrl, videoUrl)
            .Set(e => e.ThumbnailUrl, thumbnailUrl)
            .Set(e => e.DateUpdated, DateTime.UtcNow)
            .Set(e => e.Version, newVersion);

        var result = await mongo.Exercises.UpdateOneAsync(versionFilter, update, cancellationToken: ct);

        // Double-guard: if ModifiedCount == 0 a concurrent write beat us
        if (result.ModifiedCount == 0)
        {
            await this.SendProblemAsync(409, ErrorCodes.ExerciseVersionConflict,
                "Version conflict. The exercise was modified concurrently.", ct);
            return;
        }

        if (becomesPrivate)
        {
            await copier.CopyIntoOtherCoachesAsync(exercise, trainerId, ExerciseWithdrawal.MadePrivate, ct);
        }

        // Re-fetch for response so Version in the response reflects the bumped value
        using var updatedCursor = await mongo.Exercises.FindAsync(
            Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId),
            cancellationToken: ct);
        var updated = await updatedCursor.FirstOrDefaultAsync(ct);

        var tags = scope.SystemOnly
            ? []
            : (await TrainingTagLookup.GetTagsByExerciseIdAsync(mongo, scope.UserId, [updated!.ExternalId], ct))
                .GetValueOrDefault(updated.ExternalId);

        await Send.OkAsync(ExerciseSummary.FromDocument(updated, scope, tags: tags), ct);
    }

    // Own Public workouts and sessions holding the exercise: without a resolution the change is
    // refused with the lists and the choices; with one it is applied here. Returns false once a
    // response was written.
    private async Task<bool> TryResolveOwnPublicContentAsync(
        UpdateExerciseRequest req, Exercise exercise, Guid trainerId, CancellationToken ct)
    {
        var workouts = await copier.FindOwnWorkoutsAsync(req.ExerciseId, trainerId, publicOnly: true, ct);
        var sessions = await sessionCopier.FindOwnSessionsAsync(req.ExerciseId, trainerId, publicOnly: true, ct);

        if (workouts.Count == 0 && sessions.Count == 0)
        {
            return true;
        }

        if (req.PublicWorkoutResolution is null)
        {
            await this.SendProblemAsync(
                409,
                ErrorCodes.ExerciseUsedInPublicWorkout,
                "The exercise is used in your public workouts or sessions. Choose what happens to them to make it private.",
                ct,
                new Dictionary<string, object?>
                {
                    ["publicWorkouts"] = workouts.Select(w => new { workoutId = w.WorkoutId, name = w.Name }).ToList(),
                    ["publicSessions"] = sessions.Select(s => new { sessionId = s.SessionId, name = s.Name }).ToList(),
                    ["resolutions"] = Enum.GetNames<PublicWorkoutResolution>()
                });

            return false;
        }

        var workoutIds = workouts.Select(w => w.WorkoutId).ToList();
        var sessionIds = sessions.Select(s => s.SessionId).ToList();

        if (req.PublicWorkoutResolution == PublicWorkoutResolution.MakeWorkoutsPrivate)
        {
            if (!await copier.MakePublicWorkoutsPrivateAsync(workoutIds, exercise.ExternalId, exercise.Name, trainerId, ct))
            {
                await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
                    "One of your sessions was modified by another request. Try again.", ct);
                return false;
            }

            await sessionCopier.MakePublicSessionsPrivateAsync(sessionIds, exercise.Name, trainerId, ct);
            return true;
        }

        if (!await copier.RemoveFromWorkoutsAsync(workoutIds, exercise, trainerId, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.WorkoutTemplateVersionConflict,
                "One of your workouts was modified by another request. Try again.", ct);
            return false;
        }

        if (!await sessionCopier.RemoveFromSessionsAsync(sessionIds, exercise, trainerId, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
                "One of your sessions was modified by another request. Try again.", ct);
            return false;
        }

        return true;
    }

    // A value equal to the stored one is an echo of an earlier save and stays valid (older documents
    // carry blob keys in the previous layout).
    private string? ResolveVideoUrl(UpdateExerciseRequest req, Exercise exercise)
    {
        if (req.VideoUrl is null || req.VideoUrl == exercise.VideoUrl || ExerciseMedia.IsYouTubeUrl(req.VideoUrl))
        {
            return req.VideoUrl;
        }

        var canonical = ExerciseMedia.ResolveOwnVideoBlob(blobStorage, req.ExerciseId, req.VideoUrl);

        if (canonical is null)
        {
            this.ThrowErrorWithCode(ErrorCodes.InvalidExerciseVideoUrl,
                "VideoUrl must be an https YouTube link or this exercise's own uploaded video.");
        }

        return canonical;
    }

    private string? ResolveThumbnailUrl(UpdateExerciseRequest req, Exercise exercise)
    {
        if (req.ThumbnailUrl is null || req.ThumbnailUrl == exercise.ThumbnailUrl)
        {
            return req.ThumbnailUrl;
        }

        var canonical = ExerciseMedia.ResolveOwnImageBlob(blobStorage, req.ExerciseId, req.ThumbnailUrl);

        if (canonical is null)
        {
            this.ThrowErrorWithCode(ErrorCodes.InvalidExerciseThumbnailUrl,
                "ThumbnailUrl must be this exercise's own uploaded image.");
        }

        return canonical;
    }
}
