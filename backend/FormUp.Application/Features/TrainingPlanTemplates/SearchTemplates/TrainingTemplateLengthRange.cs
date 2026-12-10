namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Fixed length buckets (in weeks) of the plan template library's Length filter. They do not overlap.
/// </summary>
public enum TrainingTemplateLengthRange
{
    /// <summary>Up to 4 weeks.</summary>
    UpTo4,

    /// <summary>5 to 8 weeks.</summary>
    From5To8,

    /// <summary>9 to 12 weeks.</summary>
    From9To12,

    /// <summary>More than 12 weeks.</summary>
    Over12
}
