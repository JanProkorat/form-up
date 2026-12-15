using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Full session template detail returned by get, create, update, copy, and from-plan endpoints.
/// </summary>
public class SessionTemplateDetailResponse
{
    /// <summary>
    /// Public identifier of the session template.
    /// </summary>
    public Guid TemplateId { get; set; }

    /// <summary>
    /// Display name of the template.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Localized template names (en, cs, de), when available.
    /// </summary>
    public LocalizedNames? LocalizedNames { get; set; }

    /// <summary>
    /// Optional description of the template.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Optional session-level note.
    /// </summary>
    public string? Notes { get; set; }

    /// <summary>
    /// Difficulty level of the template.
    /// </summary>
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>
    /// Coach-set duration override in minutes; null when the coach has not set one.
    /// </summary>
    public int? EstimatedDurationMinutes { get; set; }

    /// <summary>
    /// Duration computed from the blocks, in whole minutes. Shown when there is no override.
    /// </summary>
    public int ComputedDurationMinutes { get; set; }

    /// <summary>
    /// Source links of the workout blocks copied from library workouts.
    /// </summary>
    public List<SessionWorkoutSourceDto> WorkoutSources { get; set; } = [];

    /// <summary>
    /// Session-level workout format / scoring methodology.
    /// </summary>
    public WorkoutFormat Format { get; set; }

    /// <summary>
    /// Format configuration for the session. Null when Format is Standard.
    /// </summary>
    public WodConfig? FormatConfig { get; set; }

    /// <summary>
    /// Ordered workouts making up the template — the same <see cref="TrainingWorkout"/> shape
    /// used inside a training plan session, so this response maps write-side to
    /// <c>UpdateSessionRequest.Workouts</c> verbatim.
    /// </summary>
    public List<TrainingWorkout> Workouts { get; set; } = [];

    /// <summary>
    /// Standalone exercises directly on this template (not grouped under any workout) — the
    /// same <see cref="SessionExercise"/> shape used inside a training plan session, so this
    /// response maps write-side to <c>UpdateSessionRequest.StandaloneExercises</c> verbatim.
    /// </summary>
    public List<SessionExercise> StandaloneExercises { get; set; } = [];

    /// <summary>
    /// Flat, read-only view of every exercise in this template — <see cref="StandaloneExercises"/>
    /// plus every workout's nested exercises. Never send this back on a write: it has no
    /// corresponding member on the write-side session request, and sending it as standalone would
    /// persist every nested workout exercise a second time, compounding on each save.
    /// </summary>
    public IReadOnlyList<SessionExercise> AllExercises { get; set; } = [];

    /// <summary>
    /// Who can read this template besides its owner.
    /// </summary>
    public LibraryVisibility Visibility { get; set; }

    /// <summary>
    /// True when the authenticated caller is the trainer who owns this template.
    /// </summary>
    public bool IsOwnedByCurrentUser { get; set; }

    /// <summary>
    /// Exercise snapshots this template keeps after their owner made the exercise private. Owner only; empty otherwise.
    /// </summary>
    public List<SessionExerciseCopyDto> ExerciseCopies { get; set; } = [];

    /// <summary>
    /// Flags telling the owner an exercise or workout change needs a look. Owner only; empty otherwise.
    /// </summary>
    public List<SessionAttentionDto> Attention { get; set; } = [];

    /// <summary>
    /// Number of the caller's plan templates and client plans that use this session; 0 when unused.
    /// </summary>
    public int UsedInPlanCount { get; set; }

    /// <summary>
    /// When the template was created.
    /// </summary>
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When the template was last updated.
    /// </summary>
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// Optimistic concurrency version, required on <c>PUT</c> requests.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// Maps a <see cref="SessionTemplate"/> document to a <see cref="SessionTemplateDetailResponse"/>.
    /// </summary>
    /// <param name="template">The source session template document.</param>
    /// <param name="currentUserId">Id of the authenticated caller.</param>
    /// <param name="usedInPlanCount">The caller's plan templates and client plans using this session; 0 for a new document.</param>
    /// <returns>A full detail response.</returns>
    public static SessionTemplateDetailResponse FromDocument(SessionTemplate template, Guid currentUserId, int usedInPlanCount)
    {
        var isOwn = template.OwnerId == currentUserId;

        return new()
        {
            TemplateId = template.ExternalId,
            Name = template.Name,
            LocalizedNames = template.LocalizedNames,
            Description = template.Description,
            Notes = template.Notes,
            Difficulty = template.Difficulty,
            EstimatedDurationMinutes = template.EstimatedDurationMinutes,
            ComputedDurationMinutes = SessionDurationEstimator.ComputedOrEstimate(template),
            WorkoutSources = (template.WorkoutSources ?? []).Select(SessionWorkoutSourceDto.FromDocument).ToList(),
            Format = template.Format,
            FormatConfig = template.FormatConfig,
            Workouts = template.Workouts,
            StandaloneExercises = template.StandaloneExercises,
            AllExercises = template.AllExercises,
            Visibility = template.Visibility,
            IsOwnedByCurrentUser = isOwn,
            ExerciseCopies = isOwn ? (template.ExerciseCopies ?? []).Select(SessionExerciseCopyDto.FromDocument).ToList() : [],
            Attention = isOwn ? (template.Attention ?? []).Select(SessionAttentionDto.FromDocument).ToList() : [],
            UsedInPlanCount = usedInPlanCount,
            DateCreated = template.DateCreated,
            DateUpdated = template.DateUpdated,
            Version = template.Version
        };
    }
}
