using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// Owner-plus-public access helpers for workout templates.
/// </summary>
internal static class WorkoutTemplateAccess
{
    /// <summary>
    /// Matches the caller's own templates and every Public one. Visibility is matched positively:
    /// a template stored without the field never matches the Public branch, so it stays private.
    /// </summary>
    internal static FilterDefinition<WorkoutTemplate> ReadableBy(Guid callerId) =>
        Builders<WorkoutTemplate>.Filter.Or(
            Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, callerId),
            Builders<WorkoutTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public));

    /// <summary>
    /// Fetches a template by its public id alone; the caller runs the read or write denial next.
    /// </summary>
    internal static async Task<WorkoutTemplate?> FindByExternalIdAsync(
        IMongoContext mongo, Guid externalId, CancellationToken ct)
    {
        using var cursor = await mongo.WorkoutTemplates.FindAsync(
            Builders<WorkoutTemplate>.Filter.Eq(t => t.ExternalId, externalId),
            cancellationToken: ct);

        return await cursor.FirstOrDefaultAsync(ct);
    }
}
