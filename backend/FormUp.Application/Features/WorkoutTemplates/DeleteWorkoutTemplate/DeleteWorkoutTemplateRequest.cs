using FastEndpoints;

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
}
