using FormUp.Application.Domain.Documents;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// A single coach training tag, as returned by the training-tags slice and embedded as a chip on
/// exercise summaries and details.
/// </summary>
public class TrainingTagDto
{
    /// <summary>
    /// Public identifier of the tag.
    /// </summary>
    public Guid Id { get; set; }

    /// <summary>
    /// Tag label.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Projects a <see cref="TrainingTag"/> document to its API shape.
    /// </summary>
    /// <param name="tag">The tag document to project.</param>
    public static TrainingTagDto FromDocument(TrainingTag tag) => new()
    {
        Id = tag.ExternalId,
        Name = tag.Name,
    };
}
