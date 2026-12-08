using FormUp.Application.Features.SessionTemplates.Shared;

namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Paginated response for session template search results.
/// </summary>
public class SearchSessionTemplatesResponse
{
    /// <summary>
    /// List of matching session templates.
    /// </summary>
    public List<SessionTemplateSummaryDto> Templates { get; set; } = [];

    /// <summary>
    /// Total number of templates on the selected tab.
    /// </summary>
    public long TotalCount { get; set; }

    /// <summary>
    /// Counts per owner tab for the same filters, so the tab badges stay correct.
    /// </summary>
    public SearchSessionTemplatesTabCounts TabCounts { get; set; } = new();

    /// <summary>
    /// Current page number.
    /// </summary>
    public int Page { get; set; }

    /// <summary>
    /// Number of items per page.
    /// </summary>
    public int PageSize { get; set; }
}
