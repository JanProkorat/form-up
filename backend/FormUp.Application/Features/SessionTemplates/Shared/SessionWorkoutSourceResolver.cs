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
/// Turns the request's block-to-workout links into stored <see cref="SessionWorkoutSource"/> rows.
/// A link kept from the stored document is never looked up again; only a new link loads its source.
/// </summary>
internal static class SessionWorkoutSourceResolver
{
    /// <summary>
    /// Returns the sources to store, or null after writing a 404 when a newly linked workout is
    /// missing or neither the caller's own nor Public. The 404 names nothing.
    /// </summary>
    internal static async Task<List<SessionWorkoutSource>?> ResolveOrRespondAsync(
        this IEndpoint endpoint,
        IMongoContext mongo,
        Guid callerId,
        IReadOnlyCollection<TrainingWorkout> workouts,
        IReadOnlyCollection<SessionWorkoutSourceInput> inputs,
        IReadOnlyCollection<SessionWorkoutSource> existing,
        CancellationToken ct)
    {
        var blocks = workouts.ToDictionary(workout => workout.WorkoutId);
        var requested = inputs.Where(input => blocks.ContainsKey(input.WorkoutId)).ToList();

        var newIds = requested
            .Where(input => !existing.Any(link =>
                link.WorkoutId == input.WorkoutId && link.SourceWorkoutId == input.SourceWorkoutId))
            .Select(input => input.SourceWorkoutId)
            .Distinct()
            .ToList();

        var loaded = new Dictionary<Guid, WorkoutTemplate>();

        if (newIds.Count > 0)
        {
            var filter = Builders<WorkoutTemplate>.Filter.In(t => t.ExternalId, newIds)
                & Builders<WorkoutTemplate>.Filter.Or(
                    Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, callerId),
                    Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public));

            loaded = (await mongo.WorkoutTemplates.Find(filter).ToListAsync(ct))
                .ToDictionary(t => t.ExternalId);

            if (newIds.Any(id => !loaded.ContainsKey(id)))
            {
                await endpoint.SendProblemAsync(
                    404, ErrorCodes.SessionSourceWorkoutNotFound, "Source workout not found.", ct);
                return null;
            }
        }

        return requested.Select(input =>
        {
            var blockHash = SessionWorkoutContentHash.ForBlock(blocks[input.WorkoutId]);
            var kept = existing.FirstOrDefault(link =>
                link.WorkoutId == input.WorkoutId && link.SourceWorkoutId == input.SourceWorkoutId);

            if (kept is not null)
            {
                return new SessionWorkoutSource
                {
                    WorkoutId = kept.WorkoutId,
                    SourceWorkoutId = kept.SourceWorkoutId,
                    SourceWorkoutName = kept.SourceWorkoutName,
                    SourceContentHash = kept.SourceContentHash,
                    IsChanged = blockHash != kept.SourceContentHash
                };
            }

            var source = loaded[input.SourceWorkoutId];
            var sourceHash = SessionWorkoutContentHash.ForSource(source);

            return new SessionWorkoutSource
            {
                WorkoutId = input.WorkoutId,
                SourceWorkoutId = source.ExternalId,
                SourceWorkoutName = source.Name,
                SourceContentHash = sourceHash,
                IsChanged = blockHash != sourceHash
            };
        }).ToList();
    }
}
