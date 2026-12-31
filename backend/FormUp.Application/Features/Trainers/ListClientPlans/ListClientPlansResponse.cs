namespace FormUp.Application.Features.Trainers.ListClientPlans;

/// <summary>
/// Combined list of a client's nutrition and training plans returned by
/// GET /trainer/clients/{clientId}/plans.
/// </summary>
public class ListClientPlansResponse
{
    /// <summary>
    /// All plans (nutrition + training) across all statuses, newest first.
    /// </summary>
    public List<ClientPlanItem> Plans { get; set; } = [];

    /// <summary>
    /// Whether the caller's link permits viewing the client's nutrition plans.
    /// Mirrors <c>ClientProfessionalLink.CanViewNutritionPlans</c>. Lets the portal
    /// distinguish "no nutrition plans exist" from "you may not see them".
    /// </summary>
    public bool CanViewNutritionPlans { get; set; }

    /// <summary>
    /// Whether the caller's link permits viewing the client's training plans.
    /// Mirrors <c>ClientProfessionalLink.CanViewTrainingPlans</c>. Lets the portal
    /// distinguish "no training plans exist" from "you may not see them".
    /// </summary>
    public bool CanViewTrainingPlans { get; set; }
}

/// <summary>
/// A single plan entry in the combined list.
/// </summary>
public class ClientPlanItem
{
    /// <summary>
    /// The plan's public ExternalId (Guid) as stored in MongoDB.
    /// </summary>
    public Guid PlanId { get; set; }

    /// <summary>
    /// Discriminates the plan type: "Nutrition" or "Training".
    /// </summary>
    public string PlanType { get; set; } = string.Empty;

    /// <summary>
    /// Display name of the plan.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// The Monday when Week 1 begins (UTC). Null for plans where StartDate has not been set.
    /// </summary>
    public DateTime? PeriodStart { get; set; }

    /// <summary>
    /// When the plan was marked completed (UTC); for a training plan never later than its last planned day.
    /// Null for active/draft plans and open-ended plans.
    /// </summary>
    public DateTime? PeriodEnd { get; set; }

    /// <summary>
    /// Current plan status as a string: "Draft", "Active", "Completed", "Archived".
    /// </summary>
    public string Status { get; set; } = string.Empty;

    /// <summary>
    /// Planned daily energy target (kcal) from the plan's global settings.
    /// Null for training plans and for nutrition plans with no target set.
    /// </summary>
    public decimal? PlannedDailyKcal { get; set; }

    /// <summary>
    /// Id of the template the plan was created from. Null for training plans,
    /// plans not made from a template, and legacy plans.
    /// </summary>
    public Guid? SourceTemplateId { get; set; }

    /// <summary>
    /// Number of weeks in the plan. Null for training plans.
    /// </summary>
    public int? WeekCount { get; set; }

    /// <summary>
    /// Per-plan result summary. Null fields indicate the metric is not applicable
    /// (e.g. compliance is null for training plans; totalTrainings is null for nutrition plans).
    /// </summary>
    public ClientPlanResultSummary ResultSummary { get; set; } = new();
}

/// <summary>
/// Per-plan result summary. Fields not applicable to the plan type are null.
/// </summary>
public class ClientPlanResultSummary
{
    // ── Training-plan fields ──────────────────────────────────────────────

    /// <summary>
    /// Count of WorkoutLogs where PlanId == plan.ExternalId and IsCompleted == true.
    /// Null for nutrition plans.
    /// </summary>
    public int? TotalTrainings { get; set; }

    /// <summary>
    /// Count of PersonalRecords with AchievedAt in [plan.StartDate .. plan.DateCompleted ?? now].
    /// Null for nutrition plans or plans without a StartDate.
    /// </summary>
    public int? PrCount { get; set; }

    // ── Nutrition-plan fields ─────────────────────────────────────────────

    /// <summary>
    /// Eaten share of the plan's own planned meals (0-100, four decimals), from its start to the day it was
    /// completed or archived (else today), never past its last planned day. 0 when nothing was planned.
    /// Null for training plans, or when the plan has no StartDate.
    /// </summary>
    public decimal? CompliancePercent { get; set; }

    /// <summary>
    /// Body weight delta (kg) from the first BodyMeasurement on/after plan start
    /// to the last one on or before the last day used for <see cref="CompliancePercent"/>.
    /// Positive = weight gained; negative = weight lost.
    /// Null for training plans, or when fewer than two measurements exist in the window.
    /// </summary>
    public decimal? WeightDeltaKg { get; set; }
}
