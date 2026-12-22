namespace FormUp.Application.Features.TrainingPlans.CopyTrainingPlan;

/// <summary>
/// The plan created by a copy.
/// </summary>
public class CopyTrainingPlanResponse
{
    /// <summary>Public id of the new plan.</summary>
    public Guid PlanId { get; set; }

    /// <summary>Public id of the client profile the plan belongs to.</summary>
    public Guid ClientId { get; set; }

    /// <summary>Plan name.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Plan status.</summary>
    public string Status { get; set; } = string.Empty;

    /// <summary>When the plan was created (UTC).</summary>
    public DateTime DateCreated { get; set; }
}
