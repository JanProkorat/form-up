using FormUp.Application.Domain.Documents;

namespace FormUp.Application.Features.TrainingPlans.GetTrainingPlan;

/// <summary>
/// A score the client recorded in a session.
/// </summary>
public class SessionWorkoutResultDto
{
    /// <summary>The plan workout the score belongs to, or null when it cannot be told.</summary>
    public Guid? WorkoutId { get; set; }

    /// <summary>The recorded score.</summary>
    public required WodResult WodResult { get; set; }
}
