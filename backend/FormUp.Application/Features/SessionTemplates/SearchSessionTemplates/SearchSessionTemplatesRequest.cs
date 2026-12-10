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
    /// Optional level filter: matches ANY of these. Bound from the repeated <c>difficulty</c> query
    /// param. Empty applies no filter.
    /// </summary>
    [BindFrom("difficulty")]
    public List<ExerciseDifficulty> Difficulties { get; set; } = [];

    /// <summary>
    /// Optional body part filter: sessions with an exercise whose main muscles include ANY of these.
    /// Bound from the repeated <c>bodyPart</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("bodyPart")]
    public List<MuscleGroup> BodyParts { get; set; } = [];

    /// <summary>
    /// Optional format filter: sessions where any block has ANY of these formats. Standard also
    /// matches blocks with no format of their own when the session itself is Standard. Bound from
    /// the repeated <c>format</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("format")]
    public List<WorkoutFormat> Formats { get; set; } = [];

    /// <summary>
    /// Optional duration filter: sessions whose shown minutes fall in ANY of these buckets. Bound
    /// from the repeated <c>duration</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("duration")]
    public List<SessionDurationRange> Durations { get; set; } = [];

    /// <summary>
    /// Page number (1-based). Defaults to 1.
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page. Defaults to 20.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
