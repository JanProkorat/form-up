using FastEndpoints;

namespace FormUp.Application.Features.SessionTemplates.DeleteSessionTemplate;

/// <summary>
/// Request model for deleting a session template.
/// </summary>
public class DeleteSessionTemplateRequest
{
    /// <summary>
    /// Public identifier of the session template to delete.
    /// </summary>
    public Guid TemplateId { get; set; }

    /// <summary>
    /// Optimistic concurrency version, sent as the <c>version</c> query parameter. Must match the
    /// current document version.
    /// </summary>
    [QueryParam]
    public int Version { get; set; }
}
