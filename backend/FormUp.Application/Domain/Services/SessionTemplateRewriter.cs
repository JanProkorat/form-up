using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Rewrites one session template under its Version guard, re-reading it up to three times when it
/// moved. Shared by the services that change sessions on behalf of someone else's exercise or workout.
/// </summary>
internal static class SessionTemplateRewriter
{
    private const int MaxAttempts = 3;

    /// <summary>
    /// Reads the session, applies <paramref name="mutate"/> and writes it back. Returns true when the
    /// session was written, no longer exists or needed no change; false when it kept changing.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="timeProvider">Clock for the update timestamp.</param>
    /// <param name="sessionId">Public id of the session.</param>
    /// <param name="mutate">Changes the loaded session; returns false when there is nothing to write.</param>
    /// <param name="ct">Cancellation token.</param>
    internal static async Task<bool> RewriteAsync(
        IMongoContext mongo, TimeProvider timeProvider, Guid sessionId, Func<SessionTemplate, bool> mutate, CancellationToken ct)
    {
        for (var attempt = 0; attempt < MaxAttempts; attempt++)
        {
            var session = await mongo.SessionTemplates
                .Find(t => t.ExternalId == sessionId)
                .FirstOrDefaultAsync(ct);

            if (session is null || !mutate(session))
            {
                return true;
            }

            var readVersion = session.Version;
            session.Version = readVersion + 1;
            session.DateUpdated = timeProvider.GetUtcNow().UtcDateTime;

            var result = await mongo.SessionTemplates.ReplaceOneAsync(
                VersionFilter(sessionId, readVersion), session, cancellationToken: ct);

            if (result.MatchedCount > 0)
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// Keeps blocks that still match their source workout marked unchanged after the service edited
    /// their content, so the edit itself is not shown as the owner's change.
    /// </summary>
    /// <param name="session">The session whose blocks were edited.</param>
    internal static void RefreshUnchangedLinkHashes(SessionTemplate session)
    {
        foreach (var link in session.WorkoutSources ?? [])
        {
            var block = session.Workouts.FirstOrDefault(workout => workout.WorkoutId == link.WorkoutId);

            if (block is not null && link.SourceWorkoutId.HasValue && !link.IsChanged)
            {
                link.SourceContentHash = SessionWorkoutContentHash.ForBlock(block);
            }
        }
    }

    /// <summary>Filter matching sessions that hold the exercise in a block or as a standalone row.</summary>
    /// <param name="exerciseId">Public id of the exercise (or of a copy).</param>
    internal static FilterDefinition<SessionTemplate> HoldsExercise(Guid exerciseId)
    {
        var id = new BsonBinaryData(exerciseId, GuidRepresentation.Standard);

        return Builders<SessionTemplate>.Filter.Or(
            Builders<SessionTemplate>.Filter.Eq("workouts.exercises.exerciseExternalId", id),
            Builders<SessionTemplate>.Filter.Eq("exercises.exerciseExternalId", id));
    }

    /// <summary>Filter matching sessions with a block linked to any of the workouts.</summary>
    /// <param name="workoutIds">Public ids of the library workouts; must not be empty.</param>
    internal static FilterDefinition<SessionTemplate> LinksAnyWorkout(IEnumerable<Guid> workoutIds) =>
        Builders<SessionTemplate>.Filter.Or(workoutIds.Select(id =>
            Builders<SessionTemplate>.Filter.Eq(
                "workoutSources.sourceWorkoutId", new BsonBinaryData(id, GuidRepresentation.Standard))));

    // Documents written before Version existed carry no element and read back as 1.
    private static FilterDefinition<SessionTemplate> VersionFilter(Guid sessionId, int readVersion)
    {
        var builder = Builders<SessionTemplate>.Filter;
        var versionMatch = builder.Eq(t => t.Version, readVersion);

        if (readVersion == 1)
        {
            versionMatch = builder.Or(versionMatch, builder.Not(builder.Exists(t => t.Version)));
        }

        return builder.Eq(t => t.ExternalId, sessionId) & versionMatch;
    }
}
