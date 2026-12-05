using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.Exercises.Shared;

/// <summary>
/// Lightweight exercise DTO for list views.
/// </summary>
public class ExerciseSummary
{
    /// <summary>
    /// Public-facing exercise identifier.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// Resolved exercise name for display (localized based on Accept-Language).
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Original (canonical) exercise name, unaffected by language resolution.
    /// </summary>
    public string RawName { get; set; } = string.Empty;

    /// <summary>
    /// English name, if available.
    /// </summary>
    public string? NameEn { get; set; }

    /// <summary>
    /// Czech name, if available.
    /// </summary>
    public string? NameCs { get; set; }

    /// <summary>
    /// German name, if available.
    /// </summary>
    public string? NameDe { get; set; }

    /// <summary>
    /// Main muscles the exercise targets.
    /// </summary>
    public List<MuscleGroup> MainMuscles { get; set; } = [];

    /// <summary>
    /// Muscles that assist the main ones.
    /// </summary>
    public List<MuscleGroup> AlsoWorkedMuscles { get; set; } = [];

    /// <summary>
    /// Equipment required for the exercise.
    /// </summary>
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>
    /// Category of the exercise.
    /// </summary>
    public ExerciseCategory Category { get; set; }

    /// <summary>
    /// Difficulty level of the exercise.
    /// </summary>
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>
    /// URL to the video thumbnail image.
    /// </summary>
    public string? ThumbnailUrl { get; set; }

    /// <summary>
    /// URL of the demonstration video or link; null when the exercise has none.
    /// </summary>
    public string? VideoUrl { get; set; }

    /// <summary>
    /// Who can see the exercise.
    /// </summary>
    public ExerciseVisibility Visibility { get; set; }

    /// <summary>
    /// Whether the caller owns the exercise and may edit or delete it.
    /// </summary>
    public bool IsOwner { get; set; }

    /// <summary>
    /// Optimistic concurrency version. Clients must echo this back on update/delete.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// The caller's own training tags on this exercise, ordered by name. Never another coach's tags.
    /// </summary>
    public List<TrainingTagDto> Tags { get; set; } = [];

    /// <summary>
    /// Maps an <see cref="Exercise"/> document to an <see cref="ExerciseSummary"/> DTO.
    /// </summary>
    /// <param name="exercise">The exercise document.</param>
    /// <param name="scope">The caller, used to compute <see cref="IsOwner"/>.</param>
    /// <param name="language">Two-letter language code for name resolution (e.g. "cs", "de"). Defaults to "en".</param>
    /// <param name="tags">The caller's tags on this exercise; empty when omitted.</param>
    public static ExerciseSummary FromDocument(
        Exercise exercise, LibraryCallerScope scope, string? language = null, List<TrainingTagDto>? tags = null) => new()
    {
        ExerciseId = exercise.ExternalId,
        Name = exercise.LocalizedNames?.Resolve(language) ?? exercise.Name,
        RawName = exercise.Name,
        NameEn = exercise.LocalizedNames?.En,
        NameCs = exercise.LocalizedNames?.Cs,
        NameDe = exercise.LocalizedNames?.De,
        MainMuscles = exercise.MainMuscles,
        AlsoWorkedMuscles = exercise.AlsoWorkedMuscles,
        Equipment = exercise.Equipment,
        Category = exercise.Category,
        Difficulty = exercise.Difficulty,
        ThumbnailUrl = exercise.ThumbnailUrl,
        VideoUrl = exercise.VideoUrl,
        Visibility = exercise.Visibility,
        IsOwner = scope.OwnsExercise(exercise),
        Version = exercise.Version,
        Tags = tags ?? []
    };
}
