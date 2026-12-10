using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Request to search training plan templates with optional filters and pagination.
/// </summary>
public class SearchTrainingPlanTemplatesRequest
{
    /// <summary>
    /// Optional case-insensitive substring match against the template name.
    /// </summary>
    public string? Search { get; set; }

    /// <summary>
    /// Optional filter by primary fitness goal: matches ANY of these. Bound from the repeated
    /// <c>goal</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("goal")]
    public List<TrainingTemplateGoal> Goals { get; set; } = [];

    /// <summary>
    /// Optional filter by difficulty level: matches ANY of these. Bound from the repeated
    /// <c>difficulty</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("difficulty")]
    public List<ExerciseDifficulty> Difficulties { get; set; } = [];

    /// <summary>
    /// Optional filter by length bucket: matches templates whose week count is in ANY of these.
    /// Bound from the repeated <c>length</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("length")]
    public List<TrainingTemplateLengthRange> Lengths { get; set; } = [];

    /// <summary>
    /// Optional filter by training days per week, each 1-7: matches ANY of these. Bound from the
    /// repeated <c>daysPerWeek</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("daysPerWeek")]
    public List<int> DaysPerWeek { get; set; } = [];

    /// <summary>
    /// Optional usage filter: InUse keeps templates the caller has clients on, NotInUse keeps the
    /// rest; both together (or none) apply no filter. Bound from the repeated <c>usage</c> query param.
    /// </summary>
    [BindFrom("usage")]
    public List<TrainingTemplateUsage> Usages { get; set; } = [];

    /// <summary>
    /// Page number (1-based).
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
