using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Lock verdict for one stored training session.
/// </summary>
/// <param name="Session">The stored session.</param>
/// <param name="WeekNumber">Week the session sits in.</param>
/// <param name="DayOfWeek">Day of the week the session sits in (1 = Monday).</param>
/// <param name="Date">Calendar date of the slot; null when the plan has no start date.</param>
/// <param name="State">Why the session is locked, or <see cref="SessionEditLockState.Open"/>.</param>
public sealed record TrainingSessionLock(
    TrainingSession Session,
    int WeekNumber,
    int DayOfWeek,
    DateOnly? Date,
    SessionEditLockState State)
{
    /// <summary>Whether the coach may not edit, move or delete the session.</summary>
    public bool IsLocked => State != SessionEditLockState.Open;

    /// <summary>Whether the client has worked on the session, whatever its date.</summary>
    public bool HasClientActivity => State is SessionEditLockState.Started or SessionEditLockState.Finished;
}
