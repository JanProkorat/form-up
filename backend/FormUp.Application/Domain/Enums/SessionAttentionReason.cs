namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Why a session template is flagged as needing the owner's attention.
/// </summary>
public enum SessionAttentionReason
{
    /// <summary>An exercise of the session was made private and the session now holds a copy.</summary>
    ExerciseCopied,

    /// <summary>The session was made Private because an exercise or a linked workout became private.</summary>
    MadePrivate,

    /// <summary>An exercise that became private was removed from the session.</summary>
    ExerciseRemoved,

    /// <summary>A workout block lost its link to the library workout it was copied from.</summary>
    WorkoutUnlinked,

    /// <summary>A workout block was removed from the session because its library workout was deleted or made private.</summary>
    WorkoutRemoved
}
