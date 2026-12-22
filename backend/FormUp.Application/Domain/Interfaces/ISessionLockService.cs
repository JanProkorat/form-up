using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// Discriminated result for <see cref="ISessionLockService.AcquireAsync"/>.
/// The service never throws to the caller — contention is expressed as <see cref="LockConflict"/>.
/// </summary>
public abstract record AcquireResult
{
    private AcquireResult() { }

    /// <summary>
    /// The lock was acquired successfully.
    /// </summary>
    /// <param name="Lock">The newly-created lock document.</param>
    public sealed record Acquired(SessionLock Lock) : AcquireResult;

    /// <summary>
    /// The session is already locked by another party.
    /// </summary>
    public sealed record LockConflict : AcquireResult;
}

/// <summary>
/// Service for acquiring, releasing, and refreshing per-session live locks.
/// </summary>
public interface ISessionLockService
{
    /// <summary>
    /// Acquires a lock on the given session.
    /// Uses <c>InsertOneAsync</c> under a unique index on <c>sessionId</c> so that
    /// concurrent callers obtain mutual exclusion without a read-modify-write cycle.
    /// A leftover Coach/Editing document is removed and never causes a conflict.
    /// </summary>
    /// <param name="sessionId">The session to lock.</param>
    /// <param name="planId">The plan the session belongs to.</param>
    /// <param name="clientId">The client user id (for SignalR fan-out).</param>
    /// <param name="trainerId">The trainer user id (for SignalR fan-out).</param>
    /// <param name="holder">Which party is acquiring the lock.</param>
    /// <param name="type">The purpose of the lock.</param>
    /// <param name="ttl">How long the lock should be valid before auto-expiry.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>
    /// <see cref="AcquireResult.Acquired"/> on success,
    /// <see cref="AcquireResult.LockConflict"/> when the session is already locked.
    /// Never throws for a duplicate-key condition.
    /// </returns>
    Task<AcquireResult> AcquireAsync(
        Guid sessionId,
        Guid planId,
        Guid clientId,
        Guid trainerId,
        LockHolder holder,
        LockType type,
        TimeSpan ttl,
        CancellationToken ct = default);

    /// <summary>
    /// Releases an active lock on the given session.
    /// Idempotent: if the lock does not exist (already released or expired) this is a no-op success.
    /// The delete filter intentionally keys on <c>sessionId AND holder AND type</c> as an
    /// ownership guard — a caller cannot release a lock held by a different party.
    /// </summary>
    /// <param name="sessionId">The session whose lock should be removed.</param>
    /// <param name="holder">The holder expected on the lock (ownership guard).</param>
    /// <param name="type">The type expected on the lock (ownership guard).</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>
    /// <c>true</c> if a matching lock document was deleted;
    /// <c>false</c> if no document matched (already released, expired, or wrong ownership).
    /// Returning <c>false</c> is NOT an error — it is observability for the caller.
    /// Never throws.
    /// </returns>
    Task<bool> ReleaseAsync(
        Guid sessionId,
        LockHolder holder,
        LockType type,
        CancellationToken ct = default);

    /// <summary>
    /// Slides the <c>ExpiresAt</c> field forward on an existing, still-live lock (keep-alive for live sessions).
    /// A lock whose <c>ExpiresAt &lt;= UtcNow</c> is treated as logically expired and will NOT be refreshed.
    /// </summary>
    /// <param name="sessionId">The session whose lock should be refreshed.</param>
    /// <param name="type">The lock type (used as a filter guard).</param>
    /// <param name="ttl">The new TTL duration, measured from <c>DateTime.UtcNow</c>.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>
    /// <c>true</c> if a live lock was found and its <c>ExpiresAt</c> was slid forward;
    /// <c>false</c> if no matching live lock existed (lock lost, expired, or wrong type).
    /// </returns>
    Task<bool> RefreshAsync(
        Guid sessionId,
        LockType type,
        TimeSpan ttl,
        CancellationToken ct = default);

    /// <summary>
    /// Slides <c>ExpiresAt</c> forward on a still-live Client/Live lock owned by the given client.
    /// Lets a client resume its own workout after an <see cref="AcquireResult.LockConflict"/> caused by
    /// its own earlier lock. Another client's lock or an expired lock never match.
    /// </summary>
    /// <param name="sessionId">The session whose lock should be refreshed.</param>
    /// <param name="clientId">The client user id that must own the lock.</param>
    /// <param name="ttl">The new TTL duration, measured from <c>DateTime.UtcNow</c>.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns><c>true</c> if the caller's own live lock was refreshed; otherwise <c>false</c>.</returns>
    Task<bool> RefreshOwnLiveAsync(
        Guid sessionId,
        Guid clientId,
        TimeSpan ttl,
        CancellationToken ct = default);

    /// <summary>
    /// Returns the currently active (non-expired) Live locks for the given session ids.
    /// A session whose lock doc has <c>ExpiresAt &lt;= UtcNow</c> is treated as absent
    /// (i.e. <c>Stable</c>) at the query layer without waiting for the Mongo TTL reaper.
    /// </summary>
    /// <param name="sessionIds">Session ids to query.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>All active Live lock documents for the requested sessions.</returns>
    Task<IReadOnlyList<SessionLock>> GetStateAsync(
        IEnumerable<Guid> sessionIds,
        CancellationToken ct = default);
}
