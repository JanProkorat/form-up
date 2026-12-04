namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Controls who can see an exercise.
/// </summary>
public enum ExerciseVisibility
{
    /// <summary>
    /// Built-in exercise owned by the system, visible to every coach.
    /// </summary>
    System = 0,

    /// <summary>
    /// Only the owning coach can see the exercise.
    /// </summary>
    Mine = 1,

    /// <summary>
    /// Owned by one coach and visible to all coaches; only the owner can change it.
    /// </summary>
    Shared = 2
}
