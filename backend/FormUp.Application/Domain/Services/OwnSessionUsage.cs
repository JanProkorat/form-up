namespace FormUp.Application.Domain.Services;

/// <summary>
/// One of the owner's session templates that holds an exercise or links a workout.
/// </summary>
/// <param name="SessionId">Public id of the session template.</param>
/// <param name="Name">Session name.</param>
/// <param name="IsPublic">True when the session is in the public library.</param>
public readonly record struct OwnSessionUsage(Guid SessionId, string Name, bool IsPublic);
