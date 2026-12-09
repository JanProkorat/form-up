using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Application.Infrastructure.Services;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Default <see cref="IExerciseWorkoutCopier"/>, shared by the exercise update and delete endpoints.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="notificationService">Tells other coaches their workouts now hold a copy.</param>
/// <param name="sessionCopier">Gives the same coaches' sessions the same copy.</param>
/// <param name="sessionUnlinker">Unlinks other coaches' session blocks from workouts that become private.</param>
/// <param name="logger">Logger for the non-fatal notification step.</param>
public class ExerciseWorkoutCopier(
    IMongoContext mongo,
    INotificationService notificationService,
    IExerciseSessionCopier sessionCopier,
    ISessionWorkoutUnlinker sessionUnlinker,
    ILogger<ExerciseWorkoutCopier> logger) : IExerciseWorkoutCopier
{
    private const int MaxWorkoutWriteAttempts = 3;

    /// <inheritdoc />
    public async Task<IReadOnlyList<OwnWorkoutUsage>> FindOwnWorkoutsAsync(
        Guid exerciseId, Guid ownerId, bool publicOnly, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, ownerId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == exerciseId);

        if (publicOnly)
        {
            filter &= Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public);
        }

        return await mongo.WorkoutTemplates.Find(filter)
            .Project(t => new OwnWorkoutUsage(t.ExternalId, t.Name, t.Visibility == LibraryVisibility.Public))
            .ToListAsync(ct);
    }

    /// <inheritdoc />
    public async Task<bool> MakePublicWorkoutsPrivateAsync(
        IReadOnlyCollection<Guid> workoutIds, Guid exerciseId, string exerciseName, Guid ownerId, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, ownerId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
            & Builders<WorkoutTemplate>.Filter.In(t => t.ExternalId, workoutIds);

        var moving = (await mongo.WorkoutTemplates.Find(filter)
            .Project(t => new OwnWorkoutUsage(t.ExternalId, t.Name, true))
            .ToListAsync(ct)).Select(w => new WithdrawnWorkout(w.WorkoutId, w.Name)).ToList();

        // Sessions first: one that cannot be rewritten stops the change before any workout moved.
        if (!await sessionUnlinker.MakeLinkingSessionsPrivateAsync(moving, exerciseId, ownerId, ct))
        {
            return false;
        }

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
        await sessionUnlinker.UnlinkOtherCoachesSessionsAsync(moving, ownerId, WorkoutWithdrawal.MadePrivate, ct);
        return true;
    }

    // Each workout is rewritten under its own Version guard and re-read up to three times when it moved.
    /// <inheritdoc />
    public async Task<bool> RemoveFromWorkoutsAsync(
        IReadOnlyCollection<Guid> workoutIds, Exercise exercise, Guid ownerId, CancellationToken ct)
    {
        foreach (var workoutId in workoutIds)
        {
            var removed = false;

            for (var attempt = 0; attempt < MaxWorkoutWriteAttempts && !removed; attempt++)
            {
                var workout = await mongo.WorkoutTemplates
                    .Find(t => t.ExternalId == workoutId && t.OwnerTrainerId == ownerId)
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
                return false;
            }
        }

        return true;
    }

    // Sessions first: a session that cannot be rewritten stops the resolution before any workout moved.
    /// <inheritdoc />
    public async Task<bool> KeepCopyInOwnContentAsync(Exercise exercise, Guid ownerId, CancellationToken ct)
    {
        var copy = BuildCopy(exercise);

        if (!await sessionCopier.KeepCopyInOwnSessionsAsync(exercise, ownerId, copy, ct))
        {
            return false;
        }

        return await SwapForCoachAsync(exercise, ownerId, copy, ct);
    }

    // Every other coach's workout and session holding the exercise swaps the link for a copy (one
    // CopyId per coach, shared by both), gets an attention note and a version bump so an open editor
    // hits a conflict. A Public workout or session is made Private in the same write, because
    // something holding a copy cannot be Public; it also gets a MadePrivate note. The notifications
    // are best effort: the exercise is already withdrawn, so a failure is only logged.
    /// <inheritdoc />
    public async Task CopyIntoOtherCoachesAsync(
        Exercise exercise, Guid ownerId, ExerciseWithdrawal withdrawal, CancellationToken ct)
    {
        var filter = Builders<WorkoutTemplate>.Filter.Ne(t => t.OwnerTrainerId, ownerId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == exercise.ExternalId);

        var workoutCoachIds = await mongo.WorkoutTemplates.Find(filter)
            .Project(t => t.OwnerTrainerId)
            .ToListAsync(ct);
        var sessionCoachIds = await sessionCopier.FindOtherCoachIdsAsync(exercise.ExternalId, ownerId, ct);

        foreach (var coachId in workoutCoachIds.Concat(sessionCoachIds).Distinct().ToList())
        {
            var workouts = await FindOwnWorkoutsAsync(exercise.ExternalId, coachId, publicOnly: false, ct);
            var copy = BuildCopy(exercise);

            if (workouts.Count > 0)
            {
                if (await SwapForCoachAsync(exercise, coachId, copy, ct))
                {
                    await NotifyCoachAsync(coachId, exercise.Name, copy.CopyId,
                        workouts.Select(w => (w.WorkoutId, w.Name)).ToList(),
                        workouts.Where(w => w.IsPublic).Select(w => w.Name).ToList(),
                        withdrawal, ct);
                }
                else
                {
                    logger.LogWarning(
                        "Some sessions of {CoachId} could not be made private, so their workouts kept exercise {ExerciseId}",
                        coachId, exercise.ExternalId);
                }
            }

            await sessionCopier.CopyIntoCoachSessionsAsync(exercise, coachId, copy, withdrawal, ct);
        }
    }

    // The workouts that go from Public to Private run the workout trigger for the sessions linking them:
    // the coach's own Public sessions that link them but do not hold the exercise go Private first
    // (false when one cannot be rewritten, before any workout moved), other coaches' sessions are unlinked.
    private async Task<bool> SwapForCoachAsync(Exercise exercise, Guid coachId, WorkoutExerciseCopy copy, CancellationToken ct)
    {
        var movingToPrivate = (await FindOwnWorkoutsAsync(exercise.ExternalId, coachId, publicOnly: true, ct))
            .Select(w => new WithdrawnWorkout(w.WorkoutId, w.Name))
            .ToList();

        // Catalog sessions stay Public, as in the session copier.
        if (coachId != SystemUsers.AdminId
            && !await sessionUnlinker.MakeLinkingSessionsPrivateAsync(movingToPrivate, exercise.ExternalId, coachId, ct))
        {
            return false;
        }

        var coachFilter = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, coachId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(
                t => t.DefaultExercises, e => e.ExerciseExternalId == exercise.ExternalId);

        // Public workouts first: once their rows point at the copy they no longer match the
        // coach filter, so the second write only sees the workouts that were already private.
        var publicFilter = coachFilter
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public);

        await SwapLinkForCopyAsync(publicFilter, exercise, copy, movedToPrivate: true, ct);
        await SwapLinkForCopyAsync(coachFilter, exercise, copy, movedToPrivate: false, ct);

        await sessionUnlinker.UnlinkOtherCoachesSessionsAsync(movingToPrivate, coachId, WorkoutWithdrawal.MadePrivate, ct);
        return true;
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
        List<string> movedToPrivateNames, ExerciseWithdrawal withdrawal, CancellationToken ct)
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
                variant: Variant(withdrawal, movedToPrivateNames.Count > 0),
                ct: ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Workout exercise copy notification failed for {CoachId}", coachId);
        }
    }

    private static string? Variant(ExerciseWithdrawal withdrawal, bool movedToPrivate) => (withdrawal, movedToPrivate) switch
    {
        (ExerciseWithdrawal.Deleted, true) => NotificationTemplates.WorkoutExerciseCopiedDeletedMadePrivate,
        (ExerciseWithdrawal.Deleted, false) => NotificationTemplates.WorkoutExerciseCopiedDeleted,
        (_, true) => NotificationTemplates.WorkoutExerciseCopiedMadePrivate,
        _ => null
    };
}
