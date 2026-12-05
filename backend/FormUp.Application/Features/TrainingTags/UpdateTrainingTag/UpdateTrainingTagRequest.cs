namespace FormUp.Application.Features.TrainingTags.UpdateTrainingTag;

/// <summary>
/// Request for renaming a training tag. <c>TagId</c> is bound from the route.
/// </summary>
public class UpdateTrainingTagRequest
{
    /// <summary>
    /// Public identifier of the tag, from the route.
    /// </summary>
    public Guid TagId { get; set; }

    /// <summary>
    /// New tag label. Unique (case-insensitive, trimmed) per owning trainer.
    /// </summary>
    public string Name { get; set; } = string.Empty;
}
