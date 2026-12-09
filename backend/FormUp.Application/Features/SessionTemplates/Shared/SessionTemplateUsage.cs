using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Counts how many of a trainer's plan templates and client plans contain a session copied from each library session.
/// </summary>
public static class SessionTemplateUsage
{
    /// <summary>
    /// Counts, per session template id, the caller's own training plan templates plus the caller's
    /// own training plans that hold at least one session linked to it. A document counts once per id,
    /// whatever its status. Other trainers' documents are never counted, so a shared Public session
    /// never leaks its owner's usage. Ids with no usage are absent from the result.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="callerId">Trainer whose documents are counted.</param>
    /// <param name="sessionTemplateIds">Library session ids to count.</param>
    /// <param name="ct">Cancellation token.</param>
    public static async Task<Dictionary<Guid, int>> LoadCallerUsageAsync(
        IMongoContext mongo, Guid callerId, IReadOnlyCollection<Guid> sessionTemplateIds, CancellationToken ct)
    {
        var counts = new Dictionary<Guid, int>();

        if (sessionTemplateIds.Count == 0)
        {
            return counts;
        }

        var wanted = sessionTemplateIds.ToList();

        var templateWeeks = await mongo.TrainingPlanTemplates
            .Find(template => template.OwnerId == callerId
                && template.Weeks.Any(week => week.Days.Any(day => day.Sessions.Any(
                    session => wanted.Contains(session.SourceSessionTemplateId!.Value)))))
            .Project(template => template.Weeks)
            .ToListAsync(ct);

        var planWeeks = await mongo.TrainingPlans
            .Find(plan => plan.TrainerId == callerId
                && plan.Weeks.Any(week => week.Days.Any(day => day.Sessions.Any(
                    session => wanted.Contains(session.SourceSessionTemplateId!.Value)))))
            .Project(plan => plan.Weeks)
            .ToListAsync(ct);

        var daysPerDocument = templateWeeks
            .Select(weeks => weeks.SelectMany(week => week.Days))
            .Concat(planWeeks.Select(weeks => weeks.SelectMany(week => week.Days)));

        foreach (var days in daysPerDocument)
        {
            var linkedIds = days
                .SelectMany(day => day.Sessions)
                .Select(session => session.SourceSessionTemplateId)
                .Where(id => id.HasValue && wanted.Contains(id.Value))
                .Select(id => id!.Value)
                .Distinct();

            foreach (var id in linkedIds)
            {
                counts[id] = counts.GetValueOrDefault(id) + 1;
            }
        }

        return counts;
    }
}
