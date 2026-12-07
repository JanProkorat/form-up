using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Request model for searching session templates.
/// </summary>
public class SearchSessionTemplatesRequest
{
    /// <summary>
    /// Optional search term to filter templates by name.
    /// </summary>
    [BindFrom("search")]
    public string? Search { get; set; }

    /// <summary>
    /// Which sessions to show. Defaults to <see cref="SessionOwnerTab.All"/>.
    /// </summary>
    public SessionOwnerTab Owner { get; set; } = SessionOwnerTab.All;

    /// <summary>
    /// Optional level filter.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Optional body part filter: sessions with an exercise whose main muscles include it.
    /// </summary>
    public MuscleGroup? BodyPart { get; set; }

    /// <summary>
    /// Optional format filter: sessions where any block has this format. Standard also matches
    /// blocks with no format of their own when the session itself is Standard.
    /// </summary>
    public WorkoutFormat? Format { get; set; }

    /// <summary>
    /// Optional minimum duration in minutes (inclusive). Uses the override when set, else the computed minutes.
    /// </summary>
    public int? MinMinutes { get; set; }

    /// <summary>
    /// Optional maximum duration in minutes (inclusive). Uses the override when set, else the computed minutes.
    /// </summary>
    public int? MaxMinutes { get; set; }

    /// <summary>
    /// Page number (1-based). Defaults to 1.
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page. Defaults to 20.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
