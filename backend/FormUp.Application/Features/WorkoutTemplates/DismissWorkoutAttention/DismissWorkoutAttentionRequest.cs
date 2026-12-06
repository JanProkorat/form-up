namespace FormUp.Application.Features.WorkoutTemplates.DismissWorkoutAttention;

/// <summary>
/// Request for dismissing a workout's attention flags.
/// </summary>
public class DismissWorkoutAttentionRequest
{
    /// <summary>Route parameter: the workout whose flags are dismissed.</summary>
    public Guid TemplateId { get; set; }
}
