namespace FormUp.Application.Features.SessionTemplates.DismissSessionAttention;

/// <summary>
/// Request for dismissing a session's attention flags.
/// </summary>
public class DismissSessionAttentionRequest
{
    /// <summary>Route parameter: the session whose flags are dismissed.</summary>
    public Guid TemplateId { get; set; }
}
