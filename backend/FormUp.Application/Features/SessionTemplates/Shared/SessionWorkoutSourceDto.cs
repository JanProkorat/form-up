using FormUp.Application.Domain.Documents;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Source link of one workout block as returned to clients.
/// </summary>
public class SessionWorkoutSourceDto
{
    /// <summary>The block's <c>workoutId</c> within this session.</summary>
    public Guid WorkoutId { get; set; }

    /// <summary>The library workout the block was copied from. Null once the link is cut.</summary>
    public Guid? SourceWorkoutId { get; set; }

    /// <summary>Name of the source workout when it was linked.</summary>
    public string SourceWorkoutName { get; set; } = string.Empty;

    /// <summary>True when the block's content differs from the source it was linked to.</summary>
    public bool IsChanged { get; set; }

    /// <summary>Maps a stored link to the response shape.</summary>
    public static SessionWorkoutSourceDto FromDocument(SessionWorkoutSource source) => new()
    {
        WorkoutId = source.WorkoutId,
        SourceWorkoutId = source.SourceWorkoutId,
        SourceWorkoutName = source.SourceWorkoutName,
        IsChanged = source.IsChanged
    };
}
