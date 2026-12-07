using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// An exercise snapshot a session keeps after its owner made the exercise private. A session
/// row whose <c>exerciseExternalId</c> equals <see cref="CopyId"/> uses it.
/// </summary>
public class SessionExerciseCopyDto
{
    /// <summary>Identifier of the copy.</summary>
    public Guid CopyId { get; set; }

    /// <summary>Exercise name at copy time.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Main muscles of the exercise.</summary>
    public List<MuscleGroup> MainMuscles { get; set; } = [];

    /// <summary>Muscles that assist.</summary>
    public List<MuscleGroup> AlsoWorkedMuscles { get; set; } = [];

    /// <summary>Equipment required.</summary>
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>Exercise category.</summary>
    public ExerciseCategory Category { get; set; }

    /// <summary>Exercise difficulty.</summary>
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>Optional description.</summary>
    public string? Description { get; set; }

    /// <summary>Ordered how-to steps.</summary>
    public List<string> InstructionSteps { get; set; } = [];

    /// <summary>YouTube demonstration link, when the original had one.</summary>
    public string? VideoUrl { get; set; }

    /// <summary>Maps a stored copy to the DTO.</summary>
    public static SessionExerciseCopyDto FromDocument(WorkoutExerciseCopy copy) => new()
    {
        CopyId = copy.CopyId,
        Name = copy.Name,
        MainMuscles = copy.MainMuscles,
        AlsoWorkedMuscles = copy.AlsoWorkedMuscles,
        Equipment = copy.Equipment,
        Category = copy.Category,
        Difficulty = copy.Difficulty,
        Description = copy.Description,
        InstructionSteps = copy.InstructionSteps,
        VideoUrl = copy.VideoUrl
    };
}
