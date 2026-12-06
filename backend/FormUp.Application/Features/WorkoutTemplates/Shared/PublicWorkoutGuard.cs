using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// Refuses a Public workout that lists an exercise only its owner can open (visibility Mine).
/// Shared by the create and update endpoints.
/// </summary>
internal static class PublicWorkoutGuard
{
    /// <summary>
    /// Writes the 409 and returns true when <paramref name="exercises"/> holds an active Mine
    /// exercise, whoever owns it. Names come from the request snapshot, never the stored exercise,
    /// so another coach's private name does not leak.
    /// </summary>
    internal static async Task<bool> TryRefusePrivateExercisesAsync(
        this IEndpoint endpoint,
        IMongoContext mongo,
        IReadOnlyCollection<SessionExercise> exercises,
        CancellationToken ct)
    {
        var referencedIds = exercises.Select(e => e.ExerciseExternalId).Distinct().ToList();

        if (referencedIds.Count == 0)
        {
            return false;
        }

        var filter = Builders<Exercise>.Filter.In(e => e.ExternalId, referencedIds)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true)
            & Builders<Exercise>.Filter.Eq(e => e.Visibility, ExerciseVisibility.Mine);

        var privateIds = (await mongo.Exercises.Find(filter).Project(e => e.ExternalId).ToListAsync(ct)).ToHashSet();

        if (privateIds.Count == 0)
        {
            return false;
        }

        var offenders = exercises
            .Where(e => privateIds.Contains(e.ExerciseExternalId))
            .DistinctBy(e => e.ExerciseExternalId)
            .Select(e => new { exerciseId = e.ExerciseExternalId, name = e.ExerciseName })
            .ToList();

        await endpoint.SendProblemAsync(
            409,
            ErrorCodes.WorkoutTemplateHasPrivateExercises,
            "A public workout cannot contain private exercises.",
            ct,
            new Dictionary<string, object?> { ["privateExercises"] = offenders });

        return true;
    }
}
