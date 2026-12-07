namespace FormUp.Application.Domain.Enums;

/// <summary>
/// What happens to the owner's own Public workouts when an exercise they use becomes private.
/// </summary>
public enum PublicWorkoutResolution
{
    /// <summary>The affected workouts become Private and keep the exercise.</summary>
    MakeWorkoutsPrivate,

    /// <summary>The exercise is removed from the affected workouts, which stay Public.</summary>
    RemoveFromWorkouts
}
