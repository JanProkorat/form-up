namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Fixed duration buckets of the session library's Time filter. They do not overlap.
/// </summary>
public enum SessionDurationRange
{
    /// <summary>Up to 30 minutes.</summary>
    UpTo30,

    /// <summary>31 to 45 minutes.</summary>
    From31To45,

    /// <summary>46 to 60 minutes.</summary>
    From46To60,

    /// <summary>More than 60 minutes.</summary>
    Over60
}
