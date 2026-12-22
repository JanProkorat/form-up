namespace FormUp.Application.Features.TrainingPlans.UnpublishTrainingWeek;

/// <summary>
/// Request for unpublishing a week of a training plan.
/// </summary>
public class UnpublishTrainingWeekRequest
{
    /// <summary>Public id of the plan.</summary>
    public Guid PlanId { get; set; }

    /// <summary>Week number within the plan.</summary>
    public int WeekNumber { get; set; }
}
