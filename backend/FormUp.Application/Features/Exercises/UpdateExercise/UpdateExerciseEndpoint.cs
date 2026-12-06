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
/// <param name="notificationService">Tells other coaches their workouts now hold a copy.</param>
/// <param name="logger">Logger for the non-fatal notification step.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class UpdateExerciseEndpoint(
    IMongoContext mongo,
    IBlobStorageService blobStorage,
    INotificationService notificationService,
    ILogger<UpdateExerciseEndpoint> logger)
    : Endpoint<UpdateExerciseRequest, ExerciseSummary>
{
    private const int MaxWorkoutWriteAttempts = 3;

    /// <inheritdoc />
    public override void Configure()
    {
        Put("/exercises/{ExerciseId}");
        Roles(AppRoles.Trainer, AppRoles.Admin);
        Summary(s =>
        {
            s.Summary = "Update custom exercise";
            s.Description = "Updates a custom exercise. Only the trainer who created it can edit. " +
                            "Changing a Shared exercise to Mine gives other coaches' workouts a copy and moves their Public workouts to Private; " +
                            "the caller's own Public workouts that use it need a PublicWorkoutResolution. " +
                            "Uses optimistic concurrency via the Version field. Full replace: a null VideoUrl or ThumbnailUrl removes it.";
            s.Response<ExerciseSummary>(StatusCodes.Status200OK, "Updated exercise");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest,
                "Invalid request, invalid media URL, system exercise, or exercise not owned by the caller");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "Caller role may not update exercises");
            s.Response(StatusCodes.Status404NotFound, "Exercise not found, or not visible to the caller");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Stale Version (EXERCISE_VERSION_CONFLICT), a workout changed while its exercise was being removed (WORKOUT_TEMPLATE_VERSION_CONFLICT), or the exercise becomes private while the caller's Public workouts use it and no PublicWorkoutResolution was sent (EXERCISE_USED_IN_PUBLIC_WORKOUT, with the workouts and the offered resolutions)");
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

        // Resolved before the exercise write so the owner's Public workouts never hold a Mine
        // exercise; a resend after a lost exercise write finds them already resolved.
        if (becomesPrivate && !await TryResolveOwnPublicWorkoutsAsync(req, exercise, trainerId, ct))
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
            await CopyIntoOtherCoachesWorkoutsAsync(exercise, trainerId, ct);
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

    // Own Public workouts holding the exercise: without a resolution the change is refused with the
    // list and the choices; with one it is applied here. Returns false once a response was written.
    private async Task<bool> TryResolveOwnPublicWorkoutsAsync(
        UpdateExerciseRequest req, Exercise exercise, Guid trainerId, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, trainerId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == req.ExerciseId);

        var workouts = await mongo.WorkoutTemplates.Find(filter)
            .Project(t => new { workoutId = t.ExternalId, name = t.Name })
            .ToListAsync(ct);

        if (workouts.Count == 0)
        {
            return true;
        }

        if (req.PublicWorkoutResolution is null)
        {
            await this.SendProblemAsync(
                409,
                ErrorCodes.ExerciseUsedInPublicWorkout,
                "The exercise is used in your public workouts. Choose what happens to them to make it private.",
                ct,
                new Dictionary<string, object?>
                {
                    ["publicWorkouts"] = workouts,
                    ["resolutions"] = Enum.GetNames<PublicWorkoutResolution>()
                });

            return false;
        }

        var workoutIds = workouts.Select(w => w.workoutId).ToList();

        if (req.PublicWorkoutResolution == PublicWorkoutResolution.MakeWorkoutsPrivate)
        {
            await MakeWorkoutsPrivateAsync(workoutIds, exercise.Name, trainerId, ct);
            return true;
        }

        return await RemoveExerciseFromWorkoutsAsync(workoutIds, exercise, trainerId, ct);
    }

    private async Task MakeWorkoutsPrivateAsync(
        List<Guid> workoutIds, string exerciseName, Guid trainerId, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, trainerId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
            & Builders<WorkoutTemplate>.Filter.In(t => t.ExternalId, workoutIds);

        var update = Builders<WorkoutTemplate>.Update
            .Set(t => t.Visibility, LibraryVisibility.Private)
            .Set(t => t.UpdatedAt, DateTime.UtcNow)
            .Push(t => t.Attention, new WorkoutAttentionNote
            {
                Reason = WorkoutAttentionReason.MadePrivate,
                ExerciseName = exerciseName
            })
            .Inc(t => t.Version, 1);

        await mongo.WorkoutTemplates.UpdateManyAsync(filter, update, cancellationToken: ct);
    }

    // Each workout is rewritten under its own Version guard and re-read up to three times when it
    // moved. Returns false once the 409 was written.
    private async Task<bool> RemoveExerciseFromWorkoutsAsync(
        List<Guid> workoutIds, Exercise exercise, Guid trainerId, CancellationToken ct)
    {
        foreach (var workoutId in workoutIds)
        {
            var removed = false;

            for (var attempt = 0; attempt < MaxWorkoutWriteAttempts && !removed; attempt++)
            {
                var workout = await mongo.WorkoutTemplates
                    .Find(t => t.ExternalId == workoutId && t.OwnerTrainerId == trainerId)
                    .FirstOrDefaultAsync(ct);

                if (workout is null || workout.DefaultExercises.All(e => e.ExerciseExternalId != exercise.ExternalId))
                {
                    removed = true;
                    continue;
                }

                var readVersion = workout.Version;
                RemoveExercise(workout, exercise);

                var result = await mongo.WorkoutTemplates.ReplaceOneAsync(
                    t => t.ExternalId == workoutId && t.Version == readVersion, workout, cancellationToken: ct);

                removed = result.MatchedCount > 0;
            }

            if (!removed)
            {
                await this.SendProblemAsync(409, ErrorCodes.WorkoutTemplateVersionConflict,
                    "One of your workouts was modified by another request. Try again.", ct);
                return false;
            }
        }

        return true;
    }

    // Drops the rows, renumbers the rest and dissolves supersets left with a single member.
    private static void RemoveExercise(WorkoutTemplate workout, Exercise exercise)
    {
        var kept = workout.DefaultExercises
            .Where(e => e.ExerciseExternalId != exercise.ExternalId)
            .OrderBy(e => e.Order)
            .ToList();

        for (var i = 0; i < kept.Count; i++)
        {
            kept[i].Order = i + 1;
        }

        var singleMemberGroups = kept
            .Where(e => e.SupersetGroup.HasValue)
            .GroupBy(e => e.SupersetGroup!.Value)
            .Where(group => group.Count() < 2)
            .Select(group => group.Key)
            .ToHashSet();

        foreach (var row in kept.Where(e => e.SupersetGroup.HasValue && singleMemberGroups.Contains(e.SupersetGroup.Value)))
        {
            row.SupersetGroup = null;
        }

        workout.DefaultExercises = kept;
        workout.Attention.Add(new WorkoutAttentionNote
        {
            Reason = WorkoutAttentionReason.ExerciseRemoved,
            ExerciseName = exercise.Name
        });
        workout.UpdatedAt = DateTime.UtcNow;
        workout.Version += 1;
    }

    // Every other coach's workout holding the exercise swaps the link for a copy (one CopyId per
    // coach), gets an attention note and a version bump so an open editor hits a conflict. A Public
    // workout is made Private in the same write, because a workout holding a copy cannot be Public;
    // it also gets a MadePrivate note. The notification is best effort: the exercise is already
    // private, so a failure is only logged.
    private async Task CopyIntoOtherCoachesWorkoutsAsync(Exercise exercise, Guid ownerId, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Ne(t => t.OwnerTrainerId, ownerId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == exercise.ExternalId);

        var affected = await mongo.WorkoutTemplates.Find(filter)
            .Project(t => new { t.OwnerTrainerId, t.ExternalId, t.Name, t.Visibility })
            .ToListAsync(ct);

        foreach (var coachWorkouts in affected.GroupBy(w => w.OwnerTrainerId))
        {
            var copy = BuildCopy(exercise);
            var coachFilter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, coachWorkouts.Key)
                & Builders<WorkoutTemplate>.Filter.ElemMatch(
                    t => t.DefaultExercises, e => e.ExerciseExternalId == exercise.ExternalId);

            // Public workouts first: once their rows point at the copy they no longer match the
            // coach filter, so the second write only sees the workouts that were already private.
            var publicFilter = coachFilter
                & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public);

            await SwapLinkForCopyAsync(publicFilter, exercise, copy, movedToPrivate: true, ct);
            await SwapLinkForCopyAsync(coachFilter, exercise, copy, movedToPrivate: false, ct);

            await NotifyCoachAsync(coachWorkouts.Key, exercise.Name, copy.CopyId,
                coachWorkouts.Select(w => (w.ExternalId, w.Name)).ToList(),
                coachWorkouts.Where(w => w.Visibility == LibraryVisibility.Public).Select(w => w.Name).ToList(),
                ct);
        }
    }

    private async Task SwapLinkForCopyAsync(
        FilterDefinition<WorkoutTemplate> filter, Exercise exercise, WorkoutExerciseCopy copy, bool movedToPrivate, CancellationToken ct)
    {
        // One $push with every note: two Push calls on the same field overwrite each other.
        var notes = new List<WorkoutAttentionNote>
        {
            new()
            {
                Reason = WorkoutAttentionReason.ExerciseCopied,
                ExerciseName = exercise.Name,
                CopyId = copy.CopyId
            }
        };

        if (movedToPrivate)
        {
            notes.Add(new WorkoutAttentionNote
            {
                Reason = WorkoutAttentionReason.MadePrivate,
                ExerciseName = exercise.Name
            });
        }

        var update = Builders<WorkoutTemplate>.Update
            .Set("defaultExercises.$[row].exerciseExternalId", copy.CopyId)
            .Push(t => t.ExerciseCopies, copy)
            .PushEach(t => t.Attention, notes)
            .Set(t => t.UpdatedAt, DateTime.UtcNow)
            .Inc(t => t.Version, 1);

        if (movedToPrivate)
        {
            update = update.Set(t => t.Visibility, LibraryVisibility.Private);
        }

        var options = new UpdateOptions
        {
            ArrayFilters =
            [
                new BsonDocumentArrayFilterDefinition<BsonDocument>(new BsonDocument(
                    "row.exerciseExternalId",
                    new BsonBinaryData(exercise.ExternalId, GuidRepresentation.Standard)))
            ]
        };

        await mongo.WorkoutTemplates.UpdateManyAsync(filter, update, options, ct);
    }

    // Name, muscles, equipment and steps travel; uploaded media does not (the blobs belong to the
    // original exercise), and neither the owner's id nor name is stored.
    private static WorkoutExerciseCopy BuildCopy(Exercise exercise) => new()
    {
        CopyId = Guid.NewGuid(),
        Name = exercise.Name,
        MainMuscles = [.. exercise.MainMuscles],
        AlsoWorkedMuscles = [.. exercise.AlsoWorkedMuscles],
        Equipment = [.. exercise.Equipment],
        Category = exercise.Category,
        Difficulty = exercise.Difficulty,
        Description = exercise.Description,
        InstructionSteps = [.. exercise.InstructionSteps],
        VideoUrl = ExerciseMedia.IsYouTubeUrl(exercise.VideoUrl) ? exercise.VideoUrl : null
    };

    private async Task NotifyCoachAsync(
        Guid coachId, string exerciseName, Guid copyId, List<(Guid Id, string Name)> workouts,
        List<string> movedToPrivateNames, CancellationToken ct)
    {
        try
        {
            var parameters = new Dictionary<string, string>
            {
                ["exerciseName"] = exerciseName,
                ["workoutNames"] = string.Join(", ", workouts.Select(w => w.Name)),
                ["workoutIds"] = string.Join(",", workouts.Select(w => w.Id)),
                ["copyId"] = copyId.ToString()
            };

            if (movedToPrivateNames.Count > 0)
            {
                parameters["privateWorkoutNames"] = string.Join(", ", movedToPrivateNames);
            }

            await notificationService.CreateAsync(
                coachId,
                NotificationType.WorkoutExerciseCopied,
                parameters,
                variant: movedToPrivateNames.Count > 0 ? NotificationTemplates.WorkoutExerciseCopiedMadePrivate : null,
                ct: ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Workout exercise copy notification failed for {CoachId}", coachId);
        }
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
