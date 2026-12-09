using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Converts between <see cref="TrainingTemplateGoal"/> and <see cref="PrimaryGoal"/> by enum
/// name, never by integer value.
/// </summary>
public static class TrainingTemplateGoalMapping
{
    /// <summary>
    /// Maps a template goal to a plan goal; template-only goals (Strength, Endurance, Mobility)
    /// have no plan equivalent and map to null.
    /// </summary>
    public static PrimaryGoal? ToPrimaryGoal(TrainingTemplateGoal? goal) =>
        goal.HasValue && Enum.TryParse<PrimaryGoal>(goal.Value.ToString(), out var primary) && Enum.IsDefined(primary)
            ? primary
            : null;

    /// <summary>
    /// Maps a plan goal to the template goal with the same name.
    /// </summary>
    public static TrainingTemplateGoal? FromPrimaryGoal(PrimaryGoal? goal) =>
        goal.HasValue && Enum.TryParse<TrainingTemplateGoal>(goal.Value.ToString(), out var template)
            ? template
            : null;
}
