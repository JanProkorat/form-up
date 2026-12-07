using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Finds exercises only their owner can open. Shared by the Public workout and Public session guards.
/// </summary>
public static class PrivateExerciseLookup
{
    /// <summary>
    /// Returns the ids among <paramref name="exerciseIds"/> that are active exercises with
    /// visibility Mine, whoever owns them.
    /// </summary>
    public static async Task<HashSet<Guid>> FindPrivateIdsAsync(
        IMongoContext mongo, IReadOnlyCollection<Guid> exerciseIds, CancellationToken ct)
    {
        if (exerciseIds.Count == 0)
        {
            return [];
        }

        var filter = Builders<Exercise>.Filter.In(e => e.ExternalId, exerciseIds)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true)
            & Builders<Exercise>.Filter.Eq(e => e.Visibility, ExerciseVisibility.Mine);

        return (await mongo.Exercises.Find(filter).Project(e => e.ExternalId).ToListAsync(ct)).ToHashSet();
    }
}
