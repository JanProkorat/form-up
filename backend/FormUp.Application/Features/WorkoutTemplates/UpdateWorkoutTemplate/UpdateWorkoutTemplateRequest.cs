using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.CreateWorkoutTemplate;

namespace FormUp.Application.Features.WorkoutTemplates.UpdateWorkoutTemplate;

/// <summary>
/// Request for updating an existing workout template.
/// </summary>
public class UpdateWorkoutTemplateRequest
{
    /// <summary>The template's public identifier (route parameter).</summary>
    public Guid TemplateId { get; set; }

    /// <summary>Updated display name of the template.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Updated optional coach notes describing the workout as a whole.</summary>
    public string? Notes { get; set; }

    /// <summary>Updated default workout format. Null means no format override.</summary>
    public WorkoutFormat? DefaultFormat { get; set; }

    /// <summary>Updated default format configuration.</summary>
    public WodConfig? DefaultFormatConfig { get; set; }

    /// <summary>Updated default rest between sets in seconds (0-600). Standard workouts only.</summary>
    public int? RestBetweenSetsSeconds { get; set; }

    /// <summary>Updated default rest between exercises in seconds (0-600). Standard workouts only.</summary>
    public int? RestBetweenExercisesSeconds { get; set; }

    /// <summary>Updated default exercises.</summary>
    public List<CreateWorkoutTemplateExerciseRequest> DefaultExercises { get; set; } = [];

    /// <summary>Expected version for optimistic concurrency control.</summary>
    public int Version { get; set; }

    /// <summary>New visibility. Null keeps the template's current visibility.</summary>
    public LibraryVisibility? Visibility { get; set; }

    /// <summary>
    /// What to do with the caller's own Public sessions that link this workout when it becomes
    /// Private. Required only when such sessions exist.
    /// </summary>
    public PublicSessionResolution? PublicSessionResolution { get; set; }
}
