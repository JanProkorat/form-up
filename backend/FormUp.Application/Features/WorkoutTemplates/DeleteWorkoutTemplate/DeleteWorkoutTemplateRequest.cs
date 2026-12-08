using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;

/// <summary>
/// Request for deleting a workout template.
/// </summary>
public class DeleteWorkoutTemplateRequest
{
    /// <summary>The template's public identifier (route parameter).</summary>
    public Guid TemplateId { get; set; }

    /// <summary>
    /// Optimistic concurrency version, sent as the <c>version</c> query parameter. Must match the
    /// current document version.
    /// </summary>
    [QueryParam]
    public int Version { get; set; }

    /// <summary>
    /// What to do with the caller's own sessions that link the workout, sent as the
    /// <c>publicSessionResolution</c> query parameter. Required only when such sessions exist.
    /// </summary>
    [QueryParam]
    public PublicSessionResolution? PublicSessionResolution { get; set; }
}
