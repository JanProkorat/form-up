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
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.UpdateExercise;

/// <summary>
/// Updates a custom exercise. Only the owning trainer can edit.
/// Uses optimistic concurrency — the client must supply the current Version and it is bumped on each write.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="blobStorage">Blob storage service, used to validate uploaded media URLs.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class UpdateExerciseEndpoint(IMongoContext mongo, IBlobStorageService blobStorage)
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
                            "Uses optimistic concurrency via the Version field. Full replace: a null VideoUrl or ThumbnailUrl removes it.";
            s.Response<ExerciseSummary>(StatusCodes.Status200OK, "Updated exercise");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest,
                "Invalid request, invalid media URL, system exercise, or exercise not owned by the caller");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "Caller role may not update exercises");
            s.Response(StatusCodes.Status404NotFound, "Exercise not found, or not visible to the caller");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Stale Version (EXERCISE_VERSION_CONFLICT), or the exercise cannot become private because one of the caller's Public workouts uses it (EXERCISE_USED_IN_PUBLIC_WORKOUT)");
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

        if (!scope.SystemOnly
            && exercise.Visibility != ExerciseVisibility.Mine
            && req.Visibility == ExerciseVisibility.Mine
            && await TryRefuseUsedInPublicWorkoutAsync(trainerId, req.ExerciseId, ct))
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

    // Making an exercise Mine would leave it unopenable for other coaches inside a Public workout, so
    // the change is refused. Only the caller's OWN Public workouts count: another coach's Public
    // workout containing this Shared exercise must not veto the owner's privacy change (known limitation).
    private async Task<bool> TryRefuseUsedInPublicWorkoutAsync(Guid trainerId, Guid exerciseId, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, trainerId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == exerciseId);

        var workouts = await mongo.WorkoutTemplates.Find(filter)
            .Project(t => new { workoutId = t.ExternalId, name = t.Name })
            .ToListAsync(ct);

        if (workouts.Count == 0)
        {
            return false;
        }

        await this.SendProblemAsync(
            409,
            ErrorCodes.ExerciseUsedInPublicWorkout,
            "The exercise is used in one of your public workouts, so it cannot become private.",
            ct,
            new Dictionary<string, object?> { ["publicWorkouts"] = workouts });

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
