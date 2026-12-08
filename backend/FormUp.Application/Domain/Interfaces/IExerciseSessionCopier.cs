using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// Handles the session templates that hold an exercise when it stops being shared: the owner's own
/// sessions (resolution) and other coaches' sessions (an unlinked copy plus a notification).
/// </summary>
public interface IExerciseSessionCopier
{
    /// <summary>Lists the owner's sessions holding the exercise; <paramref name="publicOnly"/> limits it to Public ones.</summary>
    /// <param name="exerciseId">Public id of the exercise.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="publicOnly">True to skip Private sessions.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<IReadOnlyList<OwnSessionUsage>> FindOwnSessionsAsync(
        Guid exerciseId, Guid ownerId, bool publicOnly, CancellationToken ct);

    /// <summary>Moves the owner's listed Public sessions to Private with a note; the exercise rows stay.</summary>
    /// <param name="sessionIds">Sessions to move.</param>
    /// <param name="exerciseName">Name shown in the note.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task MakePublicSessionsPrivateAsync(
        IReadOnlyCollection<Guid> sessionIds, string exerciseName, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Removes the exercise rows from the listed sessions, each under its own version guard. Returns
    /// false when a session kept changing and could not be rewritten.
    /// </summary>
    /// <param name="sessionIds">Sessions to rewrite.</param>
    /// <param name="exercise">The exercise to remove.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> RemoveFromSessionsAsync(
        IReadOnlyCollection<Guid> sessionIds, Exercise exercise, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Gives the owner's sessions the copy in place of the exercise (Public ones become Private); no
    /// notification. Returns false when a session kept changing and could not be rewritten.
    /// </summary>
    /// <param name="exercise">The exercise being withdrawn.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="copy">The copy shared with the owner's workouts.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> KeepCopyInOwnSessionsAsync(
        Exercise exercise, Guid ownerId, WorkoutExerciseCopy copy, CancellationToken ct);

    /// <summary>Lists the coaches other than the owner whose sessions hold the exercise.</summary>
    /// <param name="exerciseId">Public id of the exercise.</param>
    /// <param name="ownerId">The owner's user id; skipped.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<IReadOnlyList<Guid>> FindOtherCoachIdsAsync(Guid exerciseId, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Swaps the exercise for the copy in one coach's sessions, makes their Public ones Private and
    /// notifies the coach. Sessions owned by the system admin keep their visibility and get no
    /// notification. A failure to rewrite or notify is logged only: the exercise is already withdrawn.
    /// </summary>
    /// <param name="exercise">The exercise being withdrawn.</param>
    /// <param name="coachId">The coach whose sessions are rewritten.</param>
    /// <param name="copy">The copy the coach's workouts share.</param>
    /// <param name="withdrawal">Why the exercise left, for the notification wording.</param>
    /// <param name="ct">Cancellation token.</param>
    Task CopyIntoCoachSessionsAsync(
        Exercise exercise, Guid coachId, WorkoutExerciseCopy copy, ExerciseWithdrawal withdrawal, CancellationToken ct);
}
