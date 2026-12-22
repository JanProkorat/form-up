using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;

/// <summary>
/// Request for a full-state update of a training plan.
/// </summary>
public class UpdateTrainingPlanRequest
{
    /// <summary>
    /// The plan's public identifier (route parameter).
    /// </summary>
    public Guid PlanId { get; set; }

    /// <summary>
    /// Updated display name.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Updated plan description.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Expected version for optimistic concurrency control.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// Full week structure to persist.
    /// </summary>
    public List<UpdateTrainingWeekRequest> Weeks { get; set; } = [];

    /// <summary>
    /// Updated start date. Must be a Monday and not in the past; fixed once the plan has started.
    /// </summary>
    public DateTime? StartDate { get; set; }

    /// <summary>
    /// Optional primary fitness goal for this plan period.
    /// When set, read sites prefer this value over the client's onboarding baseline. Omitted clears it.
    /// </summary>
    public PrimaryGoal? Goal { get; set; }

    /// <summary>
    /// Optional target body weight in kilograms for this plan period.
    /// Must be greater than zero when provided. Omitted clears it.
    /// </summary>
    public decimal? TargetWeightKg { get; set; }

    /// <summary>
    /// Difficulty level of the plan. Omitted clears it.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the client is meant to train on. Omitted clears them.
    /// </summary>
    public List<int>? TrainingDays { get; set; }
}
