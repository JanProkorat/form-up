namespace FormUp.Application.Domain.Services;

/// <summary>
/// One of the owner's workouts that holds an exercise.
/// </summary>
/// <param name="WorkoutId">Public id of the workout.</param>
/// <param name="Name">Workout name.</param>
/// <param name="IsPublic">True when the workout is in the public library.</param>
public readonly record struct OwnWorkoutUsage(Guid WorkoutId, string Name, bool IsPublic);
