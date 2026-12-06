using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// Response DTO for a single workout template.
/// </summary>
public class WorkoutTemplateResponse
{
    /// <summary>Template's public identifier.</summary>
    public Guid TemplateId { get; set; }

    /// <summary>Display name of the template.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Optional coach notes describing the workout as a whole.</summary>
    public string? Notes { get; set; }

    /// <summary>Default workout format. Null means no format override.</summary>
    public string? DefaultFormat { get; set; }

    /// <summary>Default format configuration.</summary>
    public WodConfig? DefaultFormatConfig { get; set; }

    /// <summary>Default rest between sets in seconds. Null when not set.</summary>
    public int? RestBetweenSetsSeconds { get; set; }

    /// <summary>Default rest between exercises in seconds. Null when not set.</summary>
    public int? RestBetweenExercisesSeconds { get; set; }

    /// <summary>Default exercises pre-populated when applying this template.</summary>
    public List<SessionExercise> DefaultExercises { get; set; } = [];

    /// <summary>Optimistic concurrency version.</summary>
    public int Version { get; set; }

    /// <summary>When this template was created.</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>When this template was last updated.</summary>
    public DateTime UpdatedAt { get; set; }

    /// <summary>Who may read this template: Private (owner only) or Public.</summary>
    public LibraryVisibility Visibility { get; set; }

    /// <summary>True when the calling trainer owns this template.</summary>
    public bool IsOwn { get; set; }

    /// <summary>The caller's own tags on this template. Empty when none are assigned.</summary>
    public List<TrainingTagDto> Tags { get; set; } = [];

    /// <summary>Exercise snapshots this workout holds. Sent to the owner only; empty for other readers.</summary>
    public List<WorkoutExerciseCopyDto> ExerciseCopies { get; set; } = [];

    /// <summary>Flags that need the owner's attention. Sent to the owner only; empty for other readers.</summary>
    public List<WorkoutAttentionDto> Attention { get; set; } = [];

    /// <summary>Maps a <see cref="WorkoutTemplate"/> document to the response DTO.</summary>
    public static WorkoutTemplateResponse FromDocument(
        WorkoutTemplate t, Guid callerId, List<TrainingTagDto>? tags = null)
    {
        var isOwn = callerId != Guid.Empty && t.OwnerTrainerId == callerId;

        return new()
        {
            TemplateId = t.ExternalId,
            Name = t.Name,
            Notes = t.Notes,
            DefaultFormat = t.DefaultFormat?.ToString(),
            DefaultFormatConfig = t.DefaultFormatConfig,
            RestBetweenSetsSeconds = t.RestBetweenSetsSeconds,
            RestBetweenExercisesSeconds = t.RestBetweenExercisesSeconds,
            DefaultExercises = t.DefaultExercises,
            Version = t.Version,
            CreatedAt = t.CreatedAt,
            UpdatedAt = t.UpdatedAt,
            Visibility = t.Visibility,
            IsOwn = isOwn,
            Tags = tags ?? [],
            ExerciseCopies = isOwn ? t.ExerciseCopies.Select(WorkoutExerciseCopyDto.FromDocument).ToList() : [],
            Attention = isOwn ? t.Attention.Select(WorkoutAttentionDto.FromDocument).ToList() : []
        };
    }
}
