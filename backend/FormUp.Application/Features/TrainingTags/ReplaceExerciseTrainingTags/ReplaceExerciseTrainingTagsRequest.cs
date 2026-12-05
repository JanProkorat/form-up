namespace FormUp.Application.Features.TrainingTags.ReplaceExerciseTrainingTags;

/// <summary>
/// Request body for replacing the full set of training tags on an exercise. <c>ExerciseId</c> is
/// bound from the route.
/// </summary>
public class ReplaceExerciseTrainingTagsRequest
{
    /// <summary>
    /// Public identifier of the exercise, from the route.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// Public identifiers of the tags to assign (max 20). An empty list clears the caller's tags
    /// on this exercise.
    /// </summary>
    public List<Guid> TagIds { get; set; } = [];
}
