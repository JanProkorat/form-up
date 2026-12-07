namespace FormUp.Application.Domain.Services;

/// <summary>
/// A library workout that stopped being shared or was deleted.
/// </summary>
/// <param name="WorkoutId">Public id of the workout.</param>
/// <param name="Name">Workout name.</param>
public readonly record struct WithdrawnWorkout(Guid WorkoutId, string Name);
