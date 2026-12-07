namespace FormUp.Application.Domain.Enums;

/// <summary>
/// What happens to the owner's own sessions when a workout they link becomes private or is deleted.
/// </summary>
public enum PublicSessionResolution
{
    /// <summary>The affected Public sessions become Private; on delete the blocks lose their link but stay.</summary>
    MakeSessionsPrivate,

    /// <summary>The workout blocks are removed from the affected sessions, which stay as they are.</summary>
    RemoveFromSessions
}
