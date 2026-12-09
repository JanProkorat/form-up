using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Lightweight training-plan-template summary — used for search results and as the response of
/// endpoints that create or clone a template without needing the full week tree back.
/// </summary>
public class TrainingPlanTemplateSummaryDto
{
    /// <summary>
    /// Template's public identifier.
    /// </summary>
    public Guid TemplateId { get; set; }

    /// <summary>
    /// Display name.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional free-text description.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Primary fitness goal this template targets.
    /// </summary>
    public TrainingTemplateGoal? Goal { get; set; }

    /// <summary>
    /// Difficulty level this template targets.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Number of weeks, server-computed from the template's week tree.
    /// </summary>
    public int WeekCount { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the template trains on; empty when never set.
    /// </summary>
    public List<int> TrainingDays { get; set; } = [];

    /// <summary>
    /// Training days per week, server-computed (see <see cref="TrainingPlanTemplate.DaysPerWeek"/>).
    /// </summary>
    public int DaysPerWeek { get; set; }

    /// <summary>
    /// Rounded mean estimated minutes per session across the template; null when it has no sessions.
    /// </summary>
    public int? AvgSessionMinutes { get; set; }

    /// <summary>
    /// Distinct clients the caller currently has on Draft or Active plans built from this template.
    /// </summary>
    public int UsedByClientCount { get; set; }

    /// <summary>
    /// Who can read this entry besides its owner.
    /// </summary>
    public LibraryVisibility Visibility { get; set; }

    /// <summary>
    /// True when the authenticated caller is the trainer who owns this template.
    /// </summary>
    public bool IsOwnedByCurrentUser { get; set; }

    /// <summary>
    /// Optimistic concurrency version.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// When the template was created.
    /// </summary>
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When the template was last updated.
    /// </summary>
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// Maps a <see cref="TrainingPlanTemplate"/> document to a summary DTO.
    /// </summary>
    /// <param name="template">The training plan template document.</param>
    /// <param name="currentUserId">Id of the authenticated caller.</param>
    /// <param name="usedByClientCount">Distinct clients of the caller on plans built from this template.</param>
    public static TrainingPlanTemplateSummaryDto FromDocument(
        TrainingPlanTemplate template, Guid currentUserId, int usedByClientCount) => new()
    {
        TemplateId = template.ExternalId,
        Name = template.Name,
        Description = template.Description,
        Goal = template.Goal,
        Difficulty = template.Difficulty,
        WeekCount = template.WeekCount,
        TrainingDays = template.TrainingDays,
        DaysPerWeek = template.DaysPerWeek,
        AvgSessionMinutes = TrainingPlanTemplateStats.ComputeAvgSessionMinutes(template.Weeks),
        UsedByClientCount = usedByClientCount,
        Visibility = template.Visibility,
        IsOwnedByCurrentUser = template.OwnerId == currentUserId,
        Version = template.Version,
        DateCreated = template.DateCreated,
        DateUpdated = template.DateUpdated
    };
}
