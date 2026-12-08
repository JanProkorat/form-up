using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Refuses a Public session that holds private exercises, one of its own exercise copies, or blocks
/// copied from private workouts. Mirrors the Public workout guard. A block whose link was cut counts
/// as plain content, not as a private workout.
/// </summary>
internal static class PublicSessionGuard
{
    /// <summary>
    /// Writes the 409 and returns true when the session's exercises hold an active Mine
    /// exercise or a row that uses one of the session's stored <paramref name="copies"/>, or a block
    /// in <paramref name="sources"/> links a workout that is not Public. Names come from the request
    /// snapshot, the stored copy and the stored source name, never another coach's stored document.
    /// </summary>
    internal static async Task<bool> TryRefusePrivateContentAsync(
        this IEndpoint endpoint,
        IMongoContext mongo,
        IReadOnlyCollection<TrainingWorkout> workouts,
        IReadOnlyCollection<SessionExercise> standaloneExercises,
        IReadOnlyCollection<SessionWorkoutSource> sources,
        CancellationToken ct,
        IReadOnlyCollection<WorkoutExerciseCopy>? copies = null)
    {
        var exercises = workouts.SelectMany(w => w.Exercises).Concat(standaloneExercises).ToList();

        var privateExerciseIds = await PrivateExerciseLookup.FindPrivateIdsAsync(
            mongo, exercises.Select(e => e.ExerciseExternalId).Distinct().ToList(), ct);

        var linkedIds = sources
            .Where(source => source.SourceWorkoutId.HasValue)
            .Select(source => source.SourceWorkoutId!.Value)
            .Distinct()
            .ToList();

        // A workout stored without a visibility field is private, so match "not Public".
        HashSet<Guid> privateWorkoutIds = linkedIds.Count == 0
            ? []
            : (await mongo.WorkoutTemplates
                .Find(Builders<WorkoutTemplate>.Filter.In(t => t.ExternalId, linkedIds)
                    & Builders<WorkoutTemplate>.Filter.Ne(t => t.Visibility, LibraryVisibility.Public))
                .Project(t => t.ExternalId)
                .ToListAsync(ct)).ToHashSet();

        var copyNames = (copies ?? []).ToDictionary(copy => copy.CopyId, copy => copy.Name);

        var privateExercises = exercises
            .Where(e => privateExerciseIds.Contains(e.ExerciseExternalId))
            .DistinctBy(e => e.ExerciseExternalId)
            .Select(e => new { exerciseId = e.ExerciseExternalId, name = e.ExerciseName })
            .Concat(exercises
                .Where(e => copyNames.ContainsKey(e.ExerciseExternalId))
                .DistinctBy(e => e.ExerciseExternalId)
                .Select(e => new { exerciseId = e.ExerciseExternalId, name = copyNames[e.ExerciseExternalId] }))
            .ToList();

        var privateWorkouts = sources
            .Where(source => source.SourceWorkoutId.HasValue && privateWorkoutIds.Contains(source.SourceWorkoutId.Value))
            .Select(source => new { workoutId = source.WorkoutId, name = source.SourceWorkoutName })
            .ToList();

        if (privateExercises.Count == 0 && privateWorkouts.Count == 0)
        {
            return false;
        }

        await endpoint.SendProblemAsync(
            409,
            ErrorCodes.SessionTemplateHasPrivateContent,
            "A public session cannot contain private workouts or exercises.",
            ct,
            new Dictionary<string, object?>
            {
                ["privateExercises"] = privateExercises,
                ["privateWorkouts"] = privateWorkouts
            });

        return true;
    }
}
