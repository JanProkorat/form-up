using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Exercises.UpdateExercise;

/// <summary>
/// Request model for updating a custom exercise.
/// </summary>
public class UpdateExerciseRequest
{
    /// <summary>
    /// The public identifier of the exercise to update.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// Optimistic concurrency version. Must match the current document version.
    /// </summary>
    public int Version { get; set; }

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
    /// Full replace; null removes the video. An https YouTube link, or this exercise's own uploaded video blob.
    /// </summary>
    public string? VideoUrl { get; set; }

    /// <summary>
    /// Full replace; null removes the picture. Must be this exercise's own uploaded image blob.
    /// </summary>
    public string? ThumbnailUrl { get; set; }

    /// <summary>
    /// What to do with the caller's own Public workouts that use the exercise when it changes to
    /// Mine. Required only when such workouts exist; ignored otherwise.
    /// </summary>
    public PublicWorkoutResolution? PublicWorkoutResolution { get; set; }
}
