using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB document representing an exercise in the exercise database.
/// </summary>
[BsonIgnoreExtraElements]
public class Exercise
{
    /// <summary>
    /// MongoDB internal identifier.
    /// </summary>
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public ObjectId Id { get; set; }

    /// <summary>
    /// Public-facing identifier used in API requests and responses.
    /// </summary>
    [BsonElement("externalId")]
    public Guid ExternalId { get; set; }

    /// <summary>
    /// Canonical name of the exercise.
    /// </summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Localized exercise names (en, cs, de) for multi-language support.
    /// </summary>
    [BsonElement("localizedNames")]
    [BsonIgnoreIfNull]
    public LocalizedNames? LocalizedNames { get; set; }

    /// <summary>
    /// Optional description of the exercise.
    /// </summary>
    [BsonElement("description")]
    [BsonIgnoreIfNull]
    public string? Description { get; set; }

    /// <summary>
    /// Main muscles the exercise targets. Never empty.
    /// </summary>
    [BsonElement("mainMuscles")]
    public List<MuscleGroup> MainMuscles { get; set; } = [];

    /// <summary>
    /// Muscles that assist; disjoint from <see cref="MainMuscles"/>.
    /// </summary>
    [BsonElement("alsoWorkedMuscles")]
    public List<MuscleGroup> AlsoWorkedMuscles { get; set; } = [];

    /// <summary>
    /// Equipment required for the exercise, without duplicates.
    /// </summary>
    [BsonElement("equipment")]
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>
    /// Category of the exercise.
    /// </summary>
    [BsonElement("category")]
    public ExerciseCategory Category { get; set; }

    /// <summary>
    /// Difficulty level of the exercise.
    /// </summary>
    [BsonElement("difficulty")]
    public ExerciseDifficulty Difficulty { get; set; }

    /// <summary>
    /// URL to the exercise demonstration video (an https YouTube link).
    /// </summary>
    [BsonElement("videoUrl")]
    [BsonIgnoreIfNull]
    public string? VideoUrl { get; set; }

    /// <summary>
    /// URL to the video thumbnail image.
    /// </summary>
    [BsonElement("thumbnailUrl")]
    [BsonIgnoreIfNull]
    public string? ThumbnailUrl { get; set; }

    /// <summary>
    /// Ordered how-to steps, at most 20, each 1 to 500 characters.
    /// </summary>
    [BsonElement("instructionSteps")]
    public List<string> InstructionSteps { get; set; } = [];

    /// <summary>
    /// Who can see the exercise. System exercises have no owner.
    /// </summary>
    [BsonElement("visibility")]
    [BsonRepresentation(BsonType.String)]
    public ExerciseVisibility Visibility { get; set; } = ExerciseVisibility.System;

    /// <summary>
    /// The coach who owns this exercise; null for system exercises.
    /// </summary>
    [BsonElement("trainerId")]
    [BsonIgnoreIfNull]
    public Guid? TrainerId { get; set; }

    /// <summary>
    /// Soft-delete flag. When true, the exercise is hidden from search results.
    /// </summary>
    [BsonElement("isActive")]
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// When this document was created.
    /// </summary>
    [BsonElement("dateCreated")]
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When this document was last updated.
    /// </summary>
    [BsonElement("dateUpdated")]
    [BsonIgnoreIfNull]
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// Optimistic concurrency version. Incremented on each update.
    /// Legacy documents missing this BSON field deserialize to 1 — MongoDB.Driver 3.x
    /// preserves the C# property initializer value (= 1) when the field is absent.
    /// The CAS write filter in Update/Delete handles this by also matching field-absent
    /// documents when the client echoes back Version = 1 (the value it receives for
    /// a legacy doc). After the first such write the field is stored and normal CAS applies.
    /// </summary>
    [BsonElement("version")]
    public int Version { get; set; } = 1;
}
