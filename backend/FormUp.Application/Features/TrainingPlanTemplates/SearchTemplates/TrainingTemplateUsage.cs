namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Whether a plan template is in use, for the plan template library's Usage filter.
/// </summary>
public enum TrainingTemplateUsage
{
    /// <summary>Templates the caller has clients on (Draft or Active plans).</summary>
    InUse,

    /// <summary>Templates the caller has no clients on.</summary>
    NotInUse
}
