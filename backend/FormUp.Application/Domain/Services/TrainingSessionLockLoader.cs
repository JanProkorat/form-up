using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Loads the client's records and live locks of a training plan and resolves the lock state of its sessions.
/// </summary>
public static class TrainingSessionLockLoader
{
    /// <summary>One verdict per stored session, see <see cref="TrainingSessionLockResolver"/>.</summary>
    public static async Task<List<TrainingSessionLock>> LoadAsync(
        IMongoContext mongo,
        ISessionLockService lockService,
        TrainingPlan plan,
        DateOnly clientToday,
        CancellationToken ct)
    {
        var sessionIds = plan.Weeks
            .SelectMany(w => w.Days)
            .SelectMany(d => d.Sessions)
            .Select(s => s.SessionId)
            .ToList();
        var filter = Builders<SessionExecution>.Filter.Eq(e => e.ClientId, plan.ClientId)
                     & Builders<SessionExecution>.Filter.In(e => e.SessionId, sessionIds.Cast<Guid?>());
        using var cursor = await mongo.SessionExecutions.FindAsync(filter, cancellationToken: ct);
        var executions = await cursor.ToListAsync(ct);

        return TrainingSessionLockResolver.Resolve(
            plan, executions, await lockService.GetStateAsync(sessionIds, ct), clientToday);
    }
}
