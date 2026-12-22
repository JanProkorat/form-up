namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Why the coach may no longer change a training session.
/// </summary>
public enum SessionEditLockState
{
    /// <summary>The coach may edit, move or remove the session.</summary>
    Open,

    /// <summary>The client logged some of it or is training it right now.</summary>
    Started,

    /// <summary>The client completed it.</summary>
    Finished,

    /// <summary>Its day is before the client's local today.</summary>
    DayPassed
}
