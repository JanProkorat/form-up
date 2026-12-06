using FormUp.Application.Domain.Enums;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// A snapshot of an exercise kept inside a workout after its owner made it private. It has no
/// link to the original exercise and carries no uploaded media.
/// </summary>
public class WorkoutExerciseCopy
{
    /// <summary>Identifier of the copy. A workout row's <c>ExerciseExternalId</c> holds it.</summary>
    [BsonElement("copyId")]
    public Guid CopyId { get; set; }

    /// <summary>Exercise name at copy time.</summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>Main muscles of the exercise.</summary>
    [BsonElement("mainMuscles")]
    public List<MuscleGroup> MainMuscles { get; set; } = [];

    /// <summary>Muscles that assist.</summary>
    [BsonElement("alsoWorkedMuscles")]
    public List<MuscleGroup> AlsoWorkedMuscles { get; set; } = [];

    /// <summary>Equipment required.</summary>
    [BsonElement("equipment")]
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>Exercise category.</summary>
    [BsonElement("category")]
    public ExerciseCategory Category { get; set; }

    /// <summary>Exercise difficulty.</summary>
    [BsonElement("difficulty")]
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>Optional description.</summary>
    [BsonElement("description")]
    [BsonIgnoreIfNull]
    public string? Description { get; set; }

    /// <summary>Ordered how-to steps.</summary>
    [BsonElement("instructionSteps")]
    public List<string> InstructionSteps { get; set; } = [];

    /// <summary>YouTube demonstration link. Null when the original had none or an uploaded video.</summary>
    [BsonElement("videoUrl")]
    [BsonIgnoreIfNull]
    public string? VideoUrl { get; set; }
}
