namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Request item linking one workout block to the library workout it was copied from. The server
/// derives the source name and content hash.
/// </summary>
public class SessionWorkoutSourceInput
{
    /// <summary>The block's <c>workoutId</c> within this session.</summary>
    public Guid WorkoutId { get; set; }

    /// <summary>The library workout the block was copied from.</summary>
    public Guid SourceWorkoutId { get; set; }
}
