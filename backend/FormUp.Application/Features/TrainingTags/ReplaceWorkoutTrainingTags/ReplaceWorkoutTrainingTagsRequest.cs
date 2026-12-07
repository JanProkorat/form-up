namespace FormUp.Application.Features.TrainingTags.ReplaceWorkoutTrainingTags;

/// <summary>
/// Request body for replacing the full set of training tags on a workout. <c>WorkoutId</c> is
/// bound from the route.
/// </summary>
public class ReplaceWorkoutTrainingTagsRequest
{
    /// <summary>
    /// Public identifier of the workout template, from the route.
    /// </summary>
    public Guid WorkoutId { get; set; }

    /// <summary>
    /// Public identifiers of the tags to assign (max 20). An empty list clears the caller's tags
    /// on this workout.
    /// </summary>
    public List<Guid> TagIds { get; set; } = [];
}
