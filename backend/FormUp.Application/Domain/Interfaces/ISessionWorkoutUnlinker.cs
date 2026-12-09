using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// Handles the session templates that link a library workout when it becomes private or is deleted:
/// the owner's own sessions (resolution) and other coaches' sessions (unlinked blocks plus a
/// notification). Never prompts anyone.
/// </summary>
public interface ISessionWorkoutUnlinker
{
    /// <summary>Lists the owner's sessions linking the workout; <paramref name="publicOnly"/> limits it to Public ones.</summary>
    /// <param name="workoutId">Public id of the workout.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="publicOnly">True to skip Private sessions.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<IReadOnlyList<OwnSessionUsage>> FindOwnSessionsAsync(
        Guid workoutId, Guid ownerId, bool publicOnly, CancellationToken ct);

    /// <summary>
    /// Applies the owner's choice to the listed sessions, each under its own version guard. Returns
    /// false when a session kept changing and could not be rewritten.
    /// </summary>
    /// <param name="sessionIds">Sessions to rewrite.</param>
    /// <param name="workout">The workout that is being withdrawn.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="resolution">What to do with the sessions.</param>
    /// <param name="withdrawal">Whether the workout became private or is being deleted.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> ResolveOwnSessionsAsync(
        IReadOnlyCollection<Guid> sessionIds,
        WithdrawnWorkout workout,
        Guid ownerId,
        PublicSessionResolution resolution,
        WorkoutWithdrawal withdrawal,
        CancellationToken ct);

    /// <summary>
    /// Makes the owner's Public sessions Private (link kept, one note naming the workout) when they link
    /// a workout that just went Private but do not hold the exercise that caused it; sessions holding
    /// the exercise are handled by the exercise's own resolution. Returns false when a session kept
    /// changing and could not be rewritten.
    /// </summary>
    /// <param name="workouts">The owner's workouts that are going Private.</param>
    /// <param name="exerciseId">Public id of the exercise being withdrawn.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> MakeLinkingSessionsPrivateAsync(
        IReadOnlyCollection<WithdrawnWorkout> workouts, Guid exerciseId, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Cuts the link of every other coach's block that was copied from one of the workouts, flags the
    /// session, makes their Public sessions Private and notifies each coach. Sessions owned by the
    /// system admin keep their visibility and get no notification. A failure is logged only: the
    /// workout is already withdrawn.
    /// </summary>
    /// <param name="workouts">The withdrawn workouts.</param>
    /// <param name="ownerId">The workouts' owner; their sessions are skipped.</param>
    /// <param name="withdrawal">Whether the workouts became private or were deleted.</param>
    /// <param name="ct">Cancellation token.</param>
    Task UnlinkOtherCoachesSessionsAsync(
        IReadOnlyCollection<WithdrawnWorkout> workouts, Guid ownerId, WorkoutWithdrawal withdrawal, CancellationToken ct);
}
