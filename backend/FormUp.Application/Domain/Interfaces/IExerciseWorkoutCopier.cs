using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// Handles the workouts that hold an exercise when it stops being shared: the owner's own
/// workouts (resolution) and other coaches' workouts (an unlinked copy plus a notification).
/// </summary>
public interface IExerciseWorkoutCopier
{
    /// <summary>Lists the owner's workouts holding the exercise; <paramref name="publicOnly"/> limits it to Public ones.</summary>
    /// <param name="exerciseId">Public id of the exercise.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="publicOnly">True to skip Private workouts.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<IReadOnlyList<OwnWorkoutUsage>> FindOwnWorkoutsAsync(
        Guid exerciseId, Guid ownerId, bool publicOnly, CancellationToken ct);

    /// <summary>
    /// Moves the owner's listed Public workouts to Private with a note; the exercise link stays. The
    /// owner's Public sessions linking them without holding the exercise go Private first. Returns
    /// false when such a session kept changing; no workout moved then.
    /// </summary>
    /// <param name="workoutIds">Workouts to move.</param>
    /// <param name="exerciseId">Public id of the exercise being withdrawn.</param>
    /// <param name="exerciseName">Name shown in the note.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> MakePublicWorkoutsPrivateAsync(
        IReadOnlyCollection<Guid> workoutIds, Guid exerciseId, string exerciseName, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Removes the exercise from the listed workouts, each under its own version guard. Returns false
    /// when a workout kept changing and could not be rewritten.
    /// </summary>
    /// <param name="workoutIds">Workouts to rewrite.</param>
    /// <param name="exercise">The exercise to remove.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> RemoveFromWorkoutsAsync(
        IReadOnlyCollection<Guid> workoutIds, Exercise exercise, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Gives the owner's workouts and sessions one shared copy of the exercise (Public ones become
    /// Private); no notification. Returns false when a session kept changing and could not be rewritten.
    /// </summary>
    /// <param name="exercise">The exercise being withdrawn.</param>
    /// <param name="ownerId">The owner's user id.</param>
    /// <param name="ct">Cancellation token.</param>
    Task<bool> KeepCopyInOwnContentAsync(Exercise exercise, Guid ownerId, CancellationToken ct);

    /// <summary>
    /// Gives every other coach's workouts and sessions a copy (one per coach, shared by both), makes
    /// their Public ones Private and notifies each coach. A notification failure is logged only.
    /// </summary>
    /// <param name="exercise">The exercise being withdrawn.</param>
    /// <param name="ownerId">The owner's user id; their content is skipped.</param>
    /// <param name="withdrawal">Why the exercise left, for the notification wording.</param>
    /// <param name="ct">Cancellation token.</param>
    Task CopyIntoOtherCoachesAsync(
        Exercise exercise, Guid ownerId, ExerciseWithdrawal withdrawal, CancellationToken ct);
}
