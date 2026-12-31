using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.EntityFrameworkCore;
using MongoDB.Driver;

namespace FormUp.Application.Features.Trainers.ListClientPlans;

/// <summary>
/// Returns all nutrition and training plans for a specific client, across all
/// statuses (Active, Completed, Draft, Archived), sorted newest-first (by StartDate desc,
/// then DateCreated desc as tiebreaker). Includes a per-plan result summary.
///
/// Trainer must have an active ClientProfessionalLink to the client; returns 403 if not
/// linked (matches GetClientVerdict ownership pattern).
/// </summary>
/// <param name="db">Database context.</param>
/// <param name="mongo">MongoDB context.</param>
/// <param name="complianceService">Service for calculating compliance metrics.</param>
/// <param name="audit">Audit logging service.</param>
/// <param name="linkAuthorizationService">
/// Resolves the caller's link capabilities to the client. Called only after the caller's own
/// professional profile and the target client profile are separately confirmed to exist (both
/// still 404 on their own), so a <see langword="null"/> result here can only mean "no active
/// link" — preserving the endpoint's deliberate 403 (not 404) for that case.
/// </param>
/// <param name="coachDiscipline">Narrows the link flags to the disciplines the caller holds a role for (active or removed but not yet swept).</param>
public class ListClientPlansEndpoint(
    IApplicationDbContext db,
    IMongoContext mongo,
    IComplianceService complianceService,
    IAuditService audit,
    IClientLinkAuthorizationService linkAuthorizationService,
    ICoachDisciplineAccess coachDiscipline)
    : Endpoint<ListClientPlansRequest, ListClientPlansResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/trainer/clients/{clientId}/plans");
        Roles(AppRoles.Trainer, AppRoles.Nutritionist);
        Summary(s =>
        {
            s.Summary = "List client plans";
            s.Description = "Returns all nutrition and training plans for a client (all statuses), newest first, with per-plan result summaries.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(ListClientPlansRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerUserId = Guid.Parse(userId);

        // Locate the trainer's professional profile
        var professionalProfile = await db.ProfessionalProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(pp => pp.UserId == trainerUserId, ct);

        if (professionalProfile is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        // Locate the client profile by PublicId
        var clientProfile = await db.ClientProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(cp => cp.PublicId == req.ClientId, ct);

        if (clientProfile is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        // Verify an active trainer-client link exists; return 403 (not 404) when missing. The
        // professional and client profiles are already confirmed to exist above, so a null
        // result here can only mean "no active link" — not "no professional/client profile".
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientPublicIdAsync(
            trainerUserId, req.ClientId, ct);

        if (capabilities is null)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        // A discipline is visible only when the link grants it AND the caller still holds that coach
        // role actively. Neither visible: deny outright rather than returning an empty-but-200 response
        // (matches the LinkCapabilities.GrantsNothing deny semantics from #903).
        var effective = await coachDiscipline.GetEffectiveAsync(trainerUserId, capabilities.Value, ct);

        if (effective.GrantsNothing)
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        // Every Mongo document's clientId (NutritionPlan, TrainingPlan, WorkoutLog,
        // PersonalRecord) is now keyed on ApplicationUser.Id (#840) — one identifier
        // serves all of them. clientProfile.Id is the long PK used by BodyMeasurement
        // (keyed on ClientProfileId), unrelated to the Mongo key.
        var clientUserId = clientProfile.UserId;
        var clientProfileId = clientProfile.Id;

        // Each domain's plans, session executions, personal records, and compliance/weight
        // computations are loaded only when the caller's link grants that domain's capability
        // flag — a nutrition-only link never queries SessionExecutions/PersonalRecords, and a
        // training-only link never queries body measurements or meal logs.
        var (trainingItems, trainingPlans) = effective.CanViewTrainingPlans
            ? await LoadTrainingItemsAsync(clientUserId, trainerUserId, ct)
            : ([], []);

        var (nutritionItems, nutritionPlans) = effective.CanViewNutritionPlans
            ? await LoadNutritionItemsAsync(clientUserId, clientProfileId, trainerUserId, ct)
            : ([], []);

        // Merge all plans and sort newest-first:
        // Primary sort: StartDate desc (null StartDate treated as oldest — draft plans)
        // Secondary sort: DateCreated desc as tiebreaker
        var allItems = trainingItems
            .Concat(nutritionItems)
            .OrderByDescending(p => p.PeriodStart ?? DateTime.MinValue)
            .ThenByDescending(p =>
                // retrieve DateCreated from the original plan for tiebreaker
                trainingPlans.FirstOrDefault(tp => tp.ExternalId == p.PlanId)?.DateCreated
                ?? nutritionPlans.FirstOrDefault(np => np.ExternalId == p.PlanId)?.DateCreated
                ?? DateTime.MinValue)
            .ToList();

        // Audit: professional accessing a client's plan inventory, compliance percentages and
        // weight deltas. Sibling routes reading the same measurement/compliance data (e.g.
        // GetClientMeasurements) already audit; this route read the same rows without leaving
        // a trace (F11).
        await audit.LogAsync(
            trainerUserId,
            "Read",
            "ClientPlans",
            clientProfile.PublicId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            ct: ct);

        await Send.OkAsync(new ListClientPlansResponse
        {
            Plans = allItems,
            CanViewNutritionPlans = effective.CanViewNutritionPlans,
            CanViewTrainingPlans = effective.CanViewTrainingPlans
        }, ct);
    }

    /// <summary>
    /// Loads training plans for the client along with their per-plan result summaries
    /// (total completed trainings, PR count). Only called when the caller's link grants
    /// <c>CanViewTrainingPlans</c>.
    /// </summary>
    private async Task<(List<ClientPlanItem> Items, List<Domain.Documents.TrainingPlan> Plans)> LoadTrainingItemsAsync(
        Guid clientUserId, Guid trainerUserId, CancellationToken ct)
    {
        var trainingFilter = Builders<Domain.Documents.TrainingPlan>.Filter
            .Eq(p => p.ClientId, clientUserId);
        trainingFilter &= Builders<Domain.Documents.TrainingPlan>.Filter.Eq(p => p.TrainerId, trainerUserId);
        var trainingPlans = await mongo.TrainingPlans
            .Find(trainingFilter)
            .ToListAsync(ct);

        // Compute result summaries for training plans:
        // totalTrainings = count of completed SessionExecutions (with Performance) with matching PlanId
        // prCount = count of PersonalRecords with AchievedAt in [plan.StartDate .. plan.DateCompleted ?? now]
        var trainingPlanIds = trainingPlans.Select(p => p.ExternalId).ToList();
        var completedExecutions = await mongo.SessionExecutions
            .Find(Builders<Domain.Documents.SessionExecution>.Filter.And(
                Builders<Domain.Documents.SessionExecution>.Filter.Eq(l => l.ClientId, clientUserId),
                Builders<Domain.Documents.SessionExecution>.Filter.Eq(l => l.Status, Domain.Enums.SessionExecutionStatus.Completed),
                Builders<Domain.Documents.SessionExecution>.Filter.Exists(l => l.Performance),
                Builders<Domain.Documents.SessionExecution>.Filter.In(l => l.PlanId, trainingPlanIds.Cast<Guid?>())))
            .ToListAsync(ct);

        // PersonalRecords have no planId; filter by AchievedAt window per plan (computed per plan below)
        var allPersonalRecords = await mongo.PersonalRecords
            .Find(Builders<Domain.Documents.PersonalRecord>.Filter.Eq(pr => pr.ClientId, clientUserId))
            .ToListAsync(ct);

        var items = trainingPlans.Select(plan =>
        {
            var planLogCount = completedExecutions.Count(l => l.PlanId == plan.ExternalId);

            // PR window: [plan.StartDate .. plan.DateCompleted ?? now]
            int? prCount = null;
            if (plan.StartDate.HasValue)
            {
                var prWindowEnd = plan.DateCompleted ?? DateTime.UtcNow;
                prCount = allPersonalRecords.Count(pr =>
                    pr.AchievedAt >= plan.StartDate.Value &&
                    pr.AchievedAt <= prWindowEnd);
            }

            return new ClientPlanItem
            {
                PlanId = plan.ExternalId,
                PlanType = "Training",
                Name = plan.Name,
                PeriodStart = plan.StartDate,
                PeriodEnd = ResolvePeriodEnd(plan.StartDate, plan.Weeks.Count, plan.DateCompleted),
                Status = plan.Status.ToString(),
                ResultSummary = new ClientPlanResultSummary
                {
                    TotalTrainings = planLogCount,
                    PrCount = prCount,
                    CompliancePercent = null,
                    WeightDeltaKg = null
                }
            };
        }).ToList();

        return (items, trainingPlans);
    }

    /// <summary>
    /// The completion moment, or the last planned day when the plan was completed after it.
    /// </summary>
    private static DateTime? ResolvePeriodEnd(DateTime? startDate, int weekCount, DateTime? dateCompleted)
    {
        var lastPlannedDay = weekCount > 0
            ? PlanProgressCalculator.ResolveEndDate(startDate, weekCount)
            : null;

        return dateCompleted?.Date > lastPlannedDay ? lastPlannedDay : dateCompleted;
    }

    /// <summary>
    /// The last day a nutrition plan is scored over: when it was completed or archived, else today,
    /// never past its last planned day.
    /// </summary>
    private static DateTime ResolveNutritionLastDay(Domain.Documents.NutritionPlan plan)
    {
        var stoppedAt = plan.DateCompleted
            ?? (plan.Status == NutritionPlanStatus.Archived ? plan.DateUpdated : null)
            ?? DateTime.UtcNow;
        var lastPlannedDay = plan.Weeks.Count > 0
            ? PlanProgressCalculator.ResolveEndDate(plan.StartDate, plan.Weeks.Count)
            : null;

        return stoppedAt.Date > lastPlannedDay ? lastPlannedDay.Value : stoppedAt.Date;
    }

    /// <summary>
    /// Loads nutrition plans for the client along with their per-plan result summaries
    /// (compliance %, weight delta). Only called when the caller's link grants
    /// <c>CanViewNutritionPlans</c> — body measurements are read here solely to feed
    /// <see cref="ClientPlanResultSummary.WeightDeltaKg"/> on nutrition plan items, so they
    /// are scoped to this domain rather than being independently gated.
    /// </summary>
    private async Task<(List<ClientPlanItem> Items, List<Domain.Documents.NutritionPlan> Plans)> LoadNutritionItemsAsync(
        Guid clientUserId, long clientProfileId, Guid trainerUserId, CancellationToken ct)
    {
        var nutritionFilter = Builders<Domain.Documents.NutritionPlan>.Filter
            .Eq(p => p.ClientId, clientUserId);
        nutritionFilter &= Builders<Domain.Documents.NutritionPlan>.Filter.Eq(p => p.NutritionistId, trainerUserId);
        var nutritionPlans = await mongo.NutritionPlans
            .Find(nutritionFilter)
            .ToListAsync(ct);

        // Body measurements keyed on clientProfile.Id (long PK)
        var allMeasurements = await db.BodyMeasurements
            .AsNoTracking()
            .Where(m => m.ClientProfileId == clientProfileId && m.WeightKg != null)
            .OrderBy(m => m.MeasuredAt)
            .ToListAsync(ct);

        // Score every nutrition plan concurrently — IComplianceService only
        // reads from IMongoContext (IMongoCollection is thread-safe for concurrent reads);
        // it does NOT touch the EF DbContext, so Task.WhenAll is safe here.
        // Results are captured as an index-correlated array to preserve plan order.
        // Using async lambdas so faults from the service propagate through Task.WhenAll
        // naturally (no ContinueWith+OnlyOnRanToCompletion swallowing).
        var complianceTasks = nutritionPlans.Select(async plan =>
        {
            if (!plan.StartDate.HasValue)
                return ((decimal?)null, (decimal?)null);

            var lastDay = ResolveNutritionLastDay(plan);
            var windowEnd = lastDay.AddDays(1);

            // Weight delta computation is pure in-memory — safe to run inside the projection.
            var startMeasurement = allMeasurements
                .FirstOrDefault(m => m.MeasuredAt >= plan.StartDate.Value && m.MeasuredAt < windowEnd);
            var endMeasurement = allMeasurements
                .LastOrDefault(m => m.MeasuredAt >= plan.StartDate.Value && m.MeasuredAt < windowEnd);

            decimal? weightDeltaKg = null;
            if (startMeasurement != null &&
                endMeasurement != null &&
                startMeasurement.Id != endMeasurement.Id &&
                startMeasurement.WeightKg.HasValue &&
                endMeasurement.WeightKg.HasValue)
            {
                weightDeltaKg = endMeasurement.WeightKg.Value - startMeasurement.WeightKg.Value;
            }

            var meals = await complianceService.CalculatePlanMealComplianceAsync(plan, lastDay, ct);

            // Four decimals: the web rounds to a whole number, so an earlier coarse rounding could shift it.
            var compliancePercent = meals.PlannedMeals == 0
                ? 0m
                : Math.Round(meals.EatenShare / meals.PlannedMeals * 100, 4);
            return ((decimal?)compliancePercent, weightDeltaKg);
        }).ToList();

        var complianceResults = await Task.WhenAll(complianceTasks);

        var items = nutritionPlans
            .Select((plan, i) =>
            {
                var (compliancePercent, weightDeltaKg) = complianceResults[i];
                return new ClientPlanItem
                {
                    PlanId = plan.ExternalId,
                    PlanType = "Nutrition",
                    Name = plan.Name,
                    PeriodStart = plan.StartDate,
                    PeriodEnd = ResolvePeriodEnd(plan.StartDate, plan.Weeks.Count, plan.DateCompleted),
                    Status = plan.Status.ToString(),
                    PlannedDailyKcal = plan.GlobalSettings?.DailyKcal,
                    SourceTemplateId = plan.SourceTemplateId,
                    WeekCount = plan.Weeks.Count,
                    ResultSummary = new ClientPlanResultSummary
                    {
                        TotalTrainings = null,
                        PrCount = null,
                        CompliancePercent = compliancePercent,
                        WeightDeltaKg = weightDeltaKg
                    }
                };
            })
            .ToList();

        return (items, nutritionPlans);
    }
}
