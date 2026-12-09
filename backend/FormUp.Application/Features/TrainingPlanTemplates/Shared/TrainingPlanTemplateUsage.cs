using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Counts how many distinct clients a trainer currently has on plans built from each template.
/// Unlike the nutrition counterpart it counts distinct clients, not plans, and counts Draft as
/// well as Active plans (any non-ended plan, matching the instantiate overlap check).
/// </summary>
public static class TrainingPlanTemplateUsage
{
    /// <summary>
    /// Counts distinct clients on the caller's own Draft or Active plans per source template,
    /// optionally for one template only. Other trainers' plans are never counted, so a shared
    /// Public template never leaks its owner's client count.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="callerId">Trainer whose plans are counted.</param>
    /// <param name="templateId">When set, restricts the count to this template.</param>
    /// <param name="ct">Cancellation token.</param>
    public static async Task<Dictionary<Guid, int>> LoadCallerUsageAsync(
        IMongoContext mongo, Guid callerId, Guid? templateId, CancellationToken ct)
    {
        var filterBuilder = Builders<TrainingPlan>.Filter;
        var planFilter = filterBuilder.Eq(p => p.TrainerId, callerId)
                         & filterBuilder.In(p => p.Status, [TrainingPlanStatus.Draft, TrainingPlanStatus.Active])
                         & (templateId.HasValue
                             ? filterBuilder.Eq(p => p.SourceTemplateId, templateId.Value)
                             : filterBuilder.Ne(p => p.SourceTemplateId, null));

        var plans = await mongo.TrainingPlans
            .Find(planFilter)
            .Project(p => new { p.SourceTemplateId, p.ClientId })
            .ToListAsync(ct);

        return plans
            .Where(plan => plan.SourceTemplateId.HasValue)
            .GroupBy(plan => plan.SourceTemplateId!.Value)
            .ToDictionary(group => group.Key, group => group.Select(plan => plan.ClientId).Distinct().Count());
    }
}
