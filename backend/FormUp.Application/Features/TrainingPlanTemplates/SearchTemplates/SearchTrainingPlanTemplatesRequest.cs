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
    /// Optional filter by primary fitness goal.
    /// </summary>
    public TrainingTemplateGoal? Goal { get; set; }

    /// <summary>
    /// Optional filter by difficulty level.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Optional filter by exact week count.
    /// </summary>
    public int? WeekCount { get; set; }

    /// <summary>
    /// Optional filter by minimum week count (inclusive, at least 1).
    /// </summary>
    public int? MinWeeks { get; set; }

    /// <summary>
    /// Optional filter by maximum week count (inclusive, at least 1, not below <see cref="MinWeeks"/>).
    /// </summary>
    public int? MaxWeeks { get; set; }

    /// <summary>
    /// Optional filter by training days per week (1-7).
    /// </summary>
    public int? DaysPerWeek { get; set; }

    /// <summary>
    /// Optional filter: true keeps templates the caller has clients on, false keeps the rest.
    /// </summary>
    public bool? InUse { get; set; }

    /// <summary>
    /// Page number (1-based).
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
