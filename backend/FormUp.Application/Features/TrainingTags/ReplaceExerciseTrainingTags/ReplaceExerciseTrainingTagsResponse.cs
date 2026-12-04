using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.TrainingTags.ReplaceExerciseTrainingTags;

/// <summary>
/// The resulting tag set the caller has on the exercise.
/// </summary>
public class ReplaceExerciseTrainingTagsResponse
{
    /// <summary>
    /// Public identifier of the exercise the tags were assigned to.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// The tags now assigned, ordered by name.
    /// </summary>
    public List<TrainingTagDto> Tags { get; set; } = [];
}
