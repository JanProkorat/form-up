using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Session template card for the library list.
/// </summary>
public class SessionTemplateSummaryDto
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
    /// Difficulty level of the template.
    /// </summary>
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>
    /// Coach-set duration override in minutes; null when none is set.
    /// </summary>
    public int? EstimatedDurationMinutes { get; set; }

    /// <summary>
    /// Duration computed from the blocks, in whole minutes.
    /// </summary>
    public int ComputedDurationMinutes { get; set; }

    /// <summary>
    /// The duration to show: the override when set, otherwise the computed minutes.
    /// </summary>
    public int DurationMinutes { get; set; }

    /// <summary>
    /// Number of editor blocks: workout blocks plus standalone exercise rows (each is its own block).
    /// </summary>
    public int BlockCount { get; set; }

    /// <summary>
    /// Number of standalone exercises (not grouped under any workout block).
    /// </summary>
    public int StandaloneExerciseCount { get; set; }

    /// <summary>
    /// Total exercises: those inside blocks plus the standalone ones.
    /// </summary>
    public int ExerciseCount { get; set; }

    /// <summary>
    /// Distinct block formats with their config. A block with no format of its own uses the session format.
    /// </summary>
    public List<SessionFormatSummaryDto> Formats { get; set; } = [];

    /// <summary>
    /// Main muscle groups of all exercises, without duplicates.
    /// </summary>
    public List<MuscleGroup> BodyParts { get; set; } = [];

    /// <summary>
    /// Who can read this template besides its owner.
    /// </summary>
    public LibraryVisibility Visibility { get; set; }

    /// <summary>
    /// True when the authenticated caller is the trainer who owns this template.
    /// </summary>
    public bool IsOwn { get; set; }

    /// <summary>
    /// Name of the owner when another trainer owns the template; null for the caller's own.
    /// </summary>
    public string? OwnerName { get; set; }

    /// <summary>
    /// Flags telling the owner an exercise or workout change needs a look. Owner only; empty otherwise.
    /// </summary>
    public List<SessionAttentionDto> Attention { get; set; } = [];

    /// <summary>
    /// Exercise snapshots this template keeps after their owner made the exercise private. Owner only; empty otherwise.
    /// </summary>
    public List<SessionExerciseCopyDto> ExerciseCopies { get; set; } = [];

    /// <summary>
    /// Number of the caller's plan templates and client plans that use this session; 0 when unused.
    /// </summary>
    public int UsedInPlanCount { get; set; }

    /// <summary>
    /// Optimistic concurrency version, needed to delete or update the template.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// When the template was created.
    /// </summary>
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When the template was last changed: the update time, or the creation time if never updated.
    /// </summary>
    public DateTime UpdatedAt { get; set; }

    /// <summary>
    /// Maps a <see cref="SessionTemplate"/> document to a list card.
    /// </summary>
    /// <param name="template">The source session template document.</param>
    /// <param name="currentUserId">Id of the authenticated caller.</param>
    /// <param name="musclesByExercise">Main muscles per exercise id; unknown ids add none.</param>
    /// <param name="ownerNames">Owner display names by user id.</param>
    /// <param name="usageCounts">The caller's plan usage per session template id; missing ids mean 0.</param>
    /// <returns>A summary DTO.</returns>
    public static SessionTemplateSummaryDto FromDocument(
        SessionTemplate template,
        Guid currentUserId,
        IReadOnlyDictionary<Guid, List<MuscleGroup>> musclesByExercise,
        IReadOnlyDictionary<Guid, string> ownerNames,
        IReadOnlyDictionary<Guid, int>? usageCounts = null)
    {
        var isOwn = template.OwnerId == currentUserId;
        var computed = SessionDurationEstimator.ComputedOrEstimate(template);
        var copyMuscles = (template.ExerciseCopies ?? []).ToDictionary(c => c.CopyId, c => c.MainMuscles);

        return new SessionTemplateSummaryDto
        {
            TemplateId = template.ExternalId,
            Name = template.Name,
            LocalizedNames = template.LocalizedNames,
            Description = template.Description,
            Difficulty = template.Difficulty,
            EstimatedDurationMinutes = template.EstimatedDurationMinutes,
            ComputedDurationMinutes = computed,
            DurationMinutes = template.EstimatedDurationMinutes ?? computed,
            BlockCount = template.Workouts.Count + template.StandaloneExercises.Count,
            StandaloneExerciseCount = template.StandaloneExercises.Count,
            ExerciseCount = template.AllExercises.Count,
            Formats = EffectiveFormats(template),
            BodyParts = template.AllExercises
                .SelectMany(e => musclesByExercise.GetValueOrDefault(e.ExerciseExternalId)
                    ?? copyMuscles.GetValueOrDefault(e.ExerciseExternalId)
                    ?? [])
                .Distinct()
                .ToList(),
            Visibility = template.Visibility,
            IsOwn = isOwn,
            OwnerName = isOwn ? null : ownerNames.GetValueOrDefault(template.OwnerId),
            Attention = isOwn ? (template.Attention ?? []).Select(SessionAttentionDto.FromDocument).ToList() : [],
            ExerciseCopies = isOwn ? (template.ExerciseCopies ?? []).Select(SessionExerciseCopyDto.FromDocument).ToList() : [],
            UsedInPlanCount = usageCounts?.GetValueOrDefault(template.ExternalId) ?? 0,
            Version = template.Version,
            DateCreated = template.DateCreated,
            UpdatedAt = template.DateUpdated ?? template.DateCreated
        };
    }

    private static List<SessionFormatSummaryDto> EffectiveFormats(SessionTemplate template) =>
        template.Workouts
            .Select(w => w.Format is null
                ? new SessionFormatSummaryDto { Format = template.Format, FormatConfig = template.FormatConfig }
                : new SessionFormatSummaryDto { Format = w.Format.Value, FormatConfig = w.FormatConfig })
            .Concat(template.StandaloneExercises.Select(e => new SessionFormatSummaryDto
            {
                Format = e.Format ?? WorkoutFormat.Standard,
                FormatConfig = e.FormatConfig
            }))
            .Select(f => f.Format == WorkoutFormat.Standard && !HasStandardSetup(f.FormatConfig)
                ? new SessionFormatSummaryDto { Format = f.Format }
                : f)
            .DistinctBy(f => (
                f.Format,
                f.FormatConfig?.TimeCapSeconds,
                f.FormatConfig?.IntervalSeconds,
                f.FormatConfig?.TotalRounds,
                f.FormatConfig?.WorkSeconds,
                f.FormatConfig?.RestSeconds,
                f.FormatConfig?.Scoring,
                f.FormatConfig?.RestBetweenRoundsSeconds))
            .ToList();

    /// <summary>True when a Standard workout carries rounds, a time cap, scoring or round rest.</summary>
    private static bool HasStandardSetup(WodConfig? config) =>
        config is { TimeCapSeconds: not null } or { TotalRounds: not null } or { Scoring: not null }
            or { RestBetweenRoundsSeconds: not null };
}
