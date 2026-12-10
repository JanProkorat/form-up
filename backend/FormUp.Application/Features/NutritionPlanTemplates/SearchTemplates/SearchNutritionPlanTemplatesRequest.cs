using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.NutritionPlanTemplates.SearchTemplates;

/// <summary>
/// Request to search nutrition plan templates with optional filters and pagination.
/// </summary>
public class SearchNutritionPlanTemplatesRequest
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
    public List<PrimaryGoal> Goals { get; set; } = [];

    /// <summary>
    /// Optional filter by dietary style.
    /// </summary>
    public DietaryStyle? DietaryStyle { get; set; }

    /// <summary>
    /// Optional filter by exact week count: matches ANY of these. Bound from the repeated
    /// <c>weekCount</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("weekCount")]
    public List<int> WeekCounts { get; set; } = [];

    /// <summary>
    /// Optional filter by exact meals-per-day (most common meal count over non-empty days): matches
    /// ANY of these. Bound from the repeated <c>mealsPerDay</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("mealsPerDay")]
    public List<int> MealsPerDay { get; set; } = [];

    /// <summary>
    /// Optional usage filter: InUse keeps templates the caller has an Active plan on, NotInUse keeps
    /// the rest; both together (or none) apply no filter. Bound from the repeated <c>usage</c> query param.
    /// </summary>
    [BindFrom("usage")]
    public List<NutritionTemplateUsage> Usages { get; set; } = [];

    /// <summary>
    /// Page number (1-based).
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
