using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;

namespace FormUp.Application.Features.TrainingPlanTemplates.UpdateTemplate;

/// <summary>
/// Request for a full-state update of a training plan template: replaces name, description,
/// goal/difficulty, and the week tree.
/// </summary>
public class UpdateTrainingPlanTemplateRequest
{
    /// <summary>
    /// The template's public identifier (route parameter).
    /// </summary>
    public Guid TemplateId { get; set; }

    /// <summary>
    /// Updated display name.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Updated free-text description.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Updated primary fitness goal.
    /// </summary>
    public TrainingTemplateGoal? Goal { get; set; }

    /// <summary>
    /// Updated difficulty level.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Updated weekdays (1 = Monday … 7 = Sunday) the template trains on. Each 1-7, no duplicates;
    /// omitted or empty clears them.
    /// </summary>
    public List<int>? TrainingDays { get; set; }

    /// <summary>
    /// Full week structure to persist. Replaces all existing weeks, days, sessions, workouts,
    /// and exercises.
    /// </summary>
    public List<TrainingPlanTemplateWeekRequest> Weeks { get; set; } = [];

    /// <summary>
    /// Expected version for optimistic concurrency control.
    /// </summary>
    public int Version { get; set; }
}
