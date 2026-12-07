using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.TrainingTags.ReplaceWorkoutTrainingTags;

/// <summary>
/// The resulting tag set the caller has on the workout.
/// </summary>
public class ReplaceWorkoutTrainingTagsResponse
{
    /// <summary>
    /// Public identifier of the workout template the tags were assigned to.
    /// </summary>
    public Guid WorkoutId { get; set; }

    /// <summary>
    /// The tags now assigned, ordered by name.
    /// </summary>
    public List<TrainingTagDto> Tags { get; set; } = [];
}
