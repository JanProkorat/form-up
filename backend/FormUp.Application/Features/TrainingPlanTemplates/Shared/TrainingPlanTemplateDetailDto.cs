using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Full training-plan-template detail including all weeks, days, sessions, workouts, and
/// exercises. Used by the detail <c>GET</c> and by <c>PUT</c>'s response.
/// </summary>
public class TrainingPlanTemplateDetailDto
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
    /// All weeks in the template with their days, sessions, workouts, and exercises.
    /// </summary>
    public List<TrainingTemplateWeek> Weeks { get; set; } = [];

    /// <summary>
    /// Number of weeks, server-computed from <see cref="Weeks"/>.
    /// </summary>
    public int WeekCount { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the template trains on; empty when never set.
    /// </summary>
    public List<int> TrainingDays { get; set; } = [];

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
    /// Distinct clients the caller currently has on plans built from this template (Draft or
    /// Active); same meaning as on the list summary.
    /// </summary>
    public int UsedByClientCount { get; set; }

    /// <summary>
    /// Main muscles per exercise (exercise external id to muscle groups) for every distinct
    /// exercise in the week tree; exercises that no longer exist are absent.
    /// </summary>
    public Dictionary<Guid, List<MuscleGroup>> ExerciseBodyParts { get; set; } = [];

    /// <summary>
    /// Maps a <see cref="TrainingPlanTemplate"/> document to a detailed response DTO.
    /// </summary>
    /// <param name="template">The training plan template document.</param>
    /// <param name="currentUserId">Id of the authenticated caller.</param>
    /// <param name="usedByClientCount">Caller's distinct client count on plans from this template.</param>
    /// <param name="exerciseBodyParts">Main muscles keyed by exercise external id.</param>
    public static TrainingPlanTemplateDetailDto FromDocument(
        TrainingPlanTemplate template,
        Guid currentUserId,
        int usedByClientCount,
        Dictionary<Guid, List<MuscleGroup>> exerciseBodyParts) => new()
    {
        UsedByClientCount = usedByClientCount,
        ExerciseBodyParts = exerciseBodyParts,
        TemplateId = template.ExternalId,
        Name = template.Name,
        Description = template.Description,
        Goal = template.Goal,
        Difficulty = template.Difficulty,
        Weeks = template.Weeks,
        WeekCount = template.WeekCount,
        TrainingDays = template.TrainingDays,
        Visibility = template.Visibility,
        IsOwnedByCurrentUser = template.OwnerId == currentUserId,
        Version = template.Version,
        DateCreated = template.DateCreated,
        DateUpdated = template.DateUpdated
    };
}
