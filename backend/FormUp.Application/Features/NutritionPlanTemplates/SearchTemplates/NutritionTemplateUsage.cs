namespace FormUp.Application.Features.NutritionPlanTemplates.SearchTemplates;

/// <summary>
/// Whether a nutrition plan template is in use, for the plan template library's Usage filter.
/// </summary>
public enum NutritionTemplateUsage
{
    /// <summary>Templates the caller has clients on (Active plans only).</summary>
    InUse,

    /// <summary>Templates the caller has no clients on.</summary>
    NotInUse
}
