namespace FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

/// <summary>
/// Which workouts the library list shows.
/// </summary>
public enum WorkoutOwnerTab
{
    /// <summary>The caller's own workouts plus every other trainer's Public workouts.</summary>
    All,

    /// <summary>Only the caller's own workouts, private or public.</summary>
    Mine,

    /// <summary>Only other trainers' Public workouts.</summary>
    Public
}
