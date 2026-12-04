namespace FormUp.Application.Features.TrainingTags.DeleteTrainingTag;

/// <summary>
/// Request for deleting a training tag. Bodyless — <c>TagId</c> is bound from the route.
/// </summary>
public class DeleteTrainingTagRequest
{
    /// <summary>
    /// Public identifier of the tag to delete, from the route.
    /// </summary>
    public Guid TagId { get; set; }
}
