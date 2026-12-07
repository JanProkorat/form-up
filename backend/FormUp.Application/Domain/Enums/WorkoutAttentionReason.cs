namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Why a workout is flagged as needing the owner's attention.
/// </summary>
public enum WorkoutAttentionReason
{
    /// <summary>An exercise of the workout was made private and the workout now holds a copy.</summary>
    ExerciseCopied,

    /// <summary>The workout was made Private because it used an exercise that became private.</summary>
    MadePrivate,

    /// <summary>An exercise that became private was removed from the workout.</summary>
    ExerciseRemoved
}
