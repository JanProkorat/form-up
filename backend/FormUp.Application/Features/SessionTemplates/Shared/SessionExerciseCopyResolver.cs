using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Works out which exercise copies a session template keeps on save: the ones its rows still use,
/// including copies the caller's own workouts hold when a block was added from such a workout.
/// </summary>
internal static class SessionExerciseCopyResolver
{
    /// <summary>
    /// Returns the copies to store. Copies the session already holds are kept while a row uses them;
    /// a row pointing at an unknown id pulls the copy in from the caller's own workouts, never
    /// another coach's.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="callerId">The saving trainer's user id.</param>
    /// <param name="workouts">Blocks of the saved session.</param>
    /// <param name="standaloneExercises">Standalone rows of the saved session.</param>
    /// <param name="existing">Copies the stored session already holds.</param>
    /// <param name="ct">Cancellation token.</param>
    internal static async Task<List<WorkoutExerciseCopy>> ResolveAsync(
        IMongoContext mongo,
        Guid callerId,
        IReadOnlyCollection<TrainingWorkout> workouts,
        IReadOnlyCollection<SessionExercise> standaloneExercises,
        IReadOnlyCollection<WorkoutExerciseCopy> existing,
        CancellationToken ct)
    {
        var referencedIds = workouts.SelectMany(w => w.Exercises)
            .Concat(standaloneExercises)
            .Select(e => e.ExerciseExternalId)
            .ToHashSet();

        var kept = existing.Where(copy => referencedIds.Contains(copy.CopyId)).ToList();
        var missingIds = referencedIds.Except(kept.Select(copy => copy.CopyId)).ToList();

        if (missingIds.Count == 0)
        {
            return kept;
        }

        var holders = await mongo.WorkoutTemplates
            .Find(Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, callerId)
                & Builders<WorkoutTemplate>.Filter.ElemMatch(t => t.ExerciseCopies, c => missingIds.Contains(c.CopyId)))
            .Project(t => t.ExerciseCopies)
            .ToListAsync(ct);

        var pulledIn = holders.SelectMany(copies => copies)
            .Where(copy => missingIds.Contains(copy.CopyId))
            .DistinctBy(copy => copy.CopyId);

        return [.. kept, .. pulledIn];
    }
}
