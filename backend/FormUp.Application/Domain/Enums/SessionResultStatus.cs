namespace FormUp.Application.Domain.Enums;

/// <summary>
/// How much of a session with recorded work the client got through.
/// </summary>
public enum SessionResultStatus
{
    /// <summary>The session counts as completed.</summary>
    Done,

    /// <summary>Some work is recorded, but the session is still open.</summary>
    PartlyDone
}
