using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Exercises.CreateExercise;

/// <summary>
/// Request model for creating a custom exercise.
/// </summary>
public class CreateExerciseRequest
{
    /// <summary>
    /// Canonical name of the exercise.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional English name.
    /// </summary>
    public string? NameEn { get; set; }

    /// <summary>
    /// Optional Czech name.
    /// </summary>
    public string? NameCs { get; set; }

    /// <summary>
    /// Optional German name.
    /// </summary>
    public string? NameDe { get; set; }

    /// <summary>
    /// Optional description of the exercise.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Main muscles the exercise targets. At least one.
    /// </summary>
    public List<MuscleGroup> MainMuscles { get; set; } = [];

    /// <summary>
    /// Muscles that assist; must not repeat a main muscle.
    /// </summary>
    public List<MuscleGroup> AlsoWorkedMuscles { get; set; } = [];

    /// <summary>
    /// Equipment required for the exercise, without duplicates.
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
    /// Ordered how-to steps, at most 20, each 1 to 500 characters.
    /// </summary>
    public List<string> InstructionSteps { get; set; } = [];

    /// <summary>
    /// Mine or Shared. System is reserved for the admin-only caller, who is always stored as System.
    /// </summary>
    public ExerciseVisibility Visibility { get; set; } = ExerciseVisibility.Mine;

    /// <summary>
    /// Optional https YouTube link. A blob URL is rejected here: the exercise has no id yet, so an
    /// upload is attached by a follow-up update.
    /// </summary>
    public string? VideoUrl { get; set; }

    /// <summary>
    /// Must be null on create; a picture is attached by a follow-up update after its upload.
    /// </summary>
    public string? ThumbnailUrl { get; set; }
}
