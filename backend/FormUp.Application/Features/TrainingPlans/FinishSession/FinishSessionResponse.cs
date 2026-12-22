namespace FormUp.Application.Features.TrainingPlans.FinishSession;

/// <summary>
/// Response after a trainer successfully finishes a session.
/// </summary>
public class FinishSessionResponse
{
    /// <summary>
    /// The ExternalId of the completed record.
    /// </summary>
    public Guid WorkoutLogId { get; set; }

    /// <summary>
    /// The plan ExternalId.
    /// </summary>
    public Guid PlanId { get; set; }

    /// <summary>
    /// The session identifier within the plan.
    /// </summary>
    public Guid SessionId { get; set; }

    /// <summary>
    /// The completion instant, on the day the client trained.
    /// </summary>
    public DateTime CompletedAt { get; set; }
}
