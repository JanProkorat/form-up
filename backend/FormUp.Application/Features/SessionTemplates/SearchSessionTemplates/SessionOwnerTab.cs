namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Which sessions the library list shows.
/// </summary>
public enum SessionOwnerTab
{
    /// <summary>The caller's own sessions plus every other trainer's Public sessions.</summary>
    All,

    /// <summary>Only the caller's own sessions, private or public.</summary>
    Mine,

    /// <summary>Only other trainers' Public sessions.</summary>
    Public
}
