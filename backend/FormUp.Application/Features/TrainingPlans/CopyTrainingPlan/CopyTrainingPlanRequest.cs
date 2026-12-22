namespace FormUp.Application.Features.TrainingPlans.CopyTrainingPlan;

/// <summary>
/// Request for copying a training plan to a client.
/// </summary>
public class CopyTrainingPlanRequest
{
    /// <summary>Public id of the source plan.</summary>
    public Guid PlanId { get; set; }

    /// <summary>Public id of the target client profile.</summary>
    public Guid ClientId { get; set; }

    /// <summary>Name of the copy; the source name when omitted.</summary>
    public string? Name { get; set; }

    /// <summary>Monday of week 1 of the copy, or none.</summary>
    public DateTime? StartDate { get; set; }
}
