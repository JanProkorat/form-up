using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.TrainingTags.GetTrainingTags;

/// <summary>
/// The training tags owned by the calling trainer.
/// </summary>
public class GetTrainingTagsResponse
{
    /// <summary>
    /// The caller's training tags, ordered by name.
    /// </summary>
    public List<TrainingTagDto> Tags { get; set; } = [];
}
