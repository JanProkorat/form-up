namespace FormUp.Application.Features.TrainingTags.CreateTrainingTag;

/// <summary>
/// Request body for creating a training tag owned by the calling trainer.
/// </summary>
public class CreateTrainingTagRequest
{
    /// <summary>
    /// Tag label. Unique (case-insensitive, trimmed) per owning trainer.
    /// </summary>
    public string Name { get; set; } = string.Empty;
}
