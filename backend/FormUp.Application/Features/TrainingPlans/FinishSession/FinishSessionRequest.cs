namespace FormUp.Application.Features.TrainingPlans.FinishSession;

/// <summary>
/// Request for the trainer to finish a partly done session.
/// </summary>
public class FinishSessionRequest
{
    /// <summary>
    /// The training plan ExternalId (route parameter).
    /// </summary>
    public Guid PlanId { get; set; }

    /// <summary>
    /// The session identifier within the plan's weeks (route parameter).
    /// </summary>
    public Guid SessionId { get; set; }
}
