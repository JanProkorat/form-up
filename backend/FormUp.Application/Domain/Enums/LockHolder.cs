namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Identifies which party currently holds a session lock.
/// </summary>
public enum LockHolder
{
    /// <summary>
    /// A coach; only found on leftover documents of the removed unlock.
    /// </summary>
    Coach,

    /// <summary>
    /// The client holds the lock (Live/in-progress state).
    /// </summary>
    Client
}
