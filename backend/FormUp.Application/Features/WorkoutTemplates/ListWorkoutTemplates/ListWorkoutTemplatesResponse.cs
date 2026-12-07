using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

/// <summary>
/// One page of the workout library. The total across all pages is also sent in the
/// <c>X-Total-Count</c> header.
/// </summary>
public class ListWorkoutTemplatesResponse
{
    /// <summary>The workouts on this page.</summary>
    public List<WorkoutTemplateListItem> Items { get; set; } = [];

    /// <summary>Total workouts matching the filters, across all pages.</summary>
    public long TotalCount { get; set; }

    /// <summary>Page number (1-based).</summary>
    public int Page { get; set; }

    /// <summary>Page size.</summary>
    public int PageSize { get; set; }
}

/// <summary>
/// A workout library card: summary fields only, no exercise detail.
/// </summary>
public class WorkoutTemplateListItem
{
    /// <summary>Template's public identifier.</summary>
    public Guid TemplateId { get; set; }

    /// <summary>Display name of the template.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Workout format. Standard when the template sets none.</summary>
    public WorkoutFormat Format { get; set; }

    /// <summary>Format numbers (time cap, rounds, intervals). Null for Standard.</summary>
    public WodConfig? FormatConfig { get; set; }

    /// <summary>Number of exercises in the workout.</summary>
    public int ExerciseCount { get; set; }

    /// <summary>Total planned sets across all exercises.</summary>
    public int TotalSetCount { get; set; }

    /// <summary>Distinct main muscles of the workout's exercises, in workout order.</summary>
    public List<MuscleGroup> BodyParts { get; set; } = [];

    /// <summary>Distinct equipment of the workout's exercises, in workout order.</summary>
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>The calling trainer's own tags on this workout, ordered by name.</summary>
    public List<TrainingTagDto> Tags { get; set; } = [];

    /// <summary>Who may read this template: Private or Public.</summary>
    public LibraryVisibility Visibility { get; set; }

    /// <summary>True when the calling trainer owns this template.</summary>
    public bool IsOwn { get; set; }

    /// <summary>Full name of the owning trainer. Null for the caller's own templates.</summary>
    public string? OwnerName { get; set; }

    /// <summary>True when the calling owner has unread exercise-change flags on this workout. Always false for other trainers' workouts.</summary>
    public bool NeedsAttention { get; set; }

    /// <summary>Optimistic concurrency version, needed to delete or update.</summary>
    public int Version { get; set; }

    /// <summary>When this template was last updated.</summary>
    public DateTime UpdatedAt { get; set; }
}
