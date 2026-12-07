namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// How many sessions each owner tab would show for the current filters.
/// </summary>
public class SearchSessionTemplatesTabCounts
{
    /// <summary>Count for the All tab: own sessions plus other trainers' Public ones.</summary>
    public long All { get; set; }

    /// <summary>Count for the Mine tab.</summary>
    public long Mine { get; set; }

    /// <summary>Count for the Public tab: other trainers' Public sessions only.</summary>
    public long Public { get; set; }
}
