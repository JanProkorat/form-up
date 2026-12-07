using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB root aggregate for a reusable training workout template.
/// Belongs to a specific trainer and is Private or Public (<see cref="Visibility"/>).
/// Deliberately does not implement <see cref="ILibraryDocument"/> — it is keyed on
/// <see cref="OwnerTrainerId"/> / <see cref="CreatedAt"/>, and the workout slices
/// hand-roll the owner-plus-public filter.
/// </summary>
public class WorkoutTemplate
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
    /// The trainer who owns this template. Used for per-trainer isolation on every query.
    /// </summary>
    [BsonElement("ownerTrainerId")]
    public Guid OwnerTrainerId { get; set; }

    /// <summary>
    /// Display name of the template (e.g. "Warm-up", "AMRAP Finisher").
    /// </summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional coach notes describing the workout as a whole.
    /// </summary>
    [BsonElement("notes")]
    [BsonIgnoreIfNull]
    public string? Notes { get; set; }

    /// <summary>
    /// Default workout format for workouts created from this template.
    /// Null means no format override (Standard / inherits from session).
    /// </summary>
    [BsonElement("defaultFormat")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.String)]
    public WorkoutFormat? DefaultFormat { get; set; }

    /// <summary>
    /// Default format configuration. Null when DefaultFormat is null or Standard.
    /// </summary>
    [BsonElement("defaultFormatConfig")]
    [BsonIgnoreIfNull]
    public WodConfig? DefaultFormatConfig { get; set; }

    /// <summary>
    /// Default rest between sets in seconds (0-600). Standard workouts only; an exercise's own
    /// rest overrides it.
    /// </summary>
    [BsonElement("restBetweenSetsSeconds")]
    [BsonIgnoreIfNull]
    public int? RestBetweenSetsSeconds { get; set; }

    /// <summary>
    /// Default rest between exercises in seconds (0-600). Standard workouts only.
    /// </summary>
    [BsonElement("restBetweenExercisesSeconds")]
    [BsonIgnoreIfNull]
    public int? RestBetweenExercisesSeconds { get; set; }

    /// <summary>
    /// Default exercises to pre-populate when applying this template.
    /// </summary>
    [BsonElement("defaultExercises")]
    public List<SessionExercise> DefaultExercises { get; set; } = [];

    /// <summary>
    /// UTC timestamp when this document was created.
    /// </summary>
    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// UTC timestamp when this document was last updated.
    /// </summary>
    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Optimistic concurrency version. Incremented on each update.
    /// </summary>
    [BsonElement("version")]
    public int Version { get; set; } = 1;

    /// <summary>
    /// Who may read this template. Deliberately has no initializer: a document stored without
    /// the field deserializes to Private, never Public.
    /// </summary>
    [BsonElement("visibility")]
    [BsonRepresentation(BsonType.String)]
    public LibraryVisibility Visibility { get; set; }

    /// <summary>
    /// Snapshots of exercises their owner made private. A row in <see cref="DefaultExercises"/>
    /// whose <c>ExerciseExternalId</c> equals a <see cref="WorkoutExerciseCopy.CopyId"/> uses it.
    /// </summary>
    [BsonElement("exerciseCopies")]
    public List<WorkoutExerciseCopy> ExerciseCopies { get; set; } = [];

    /// <summary>
    /// Flags that tell the owner an exercise change needs a look. Cleared when the owner saves
    /// the workout or dismisses them.
    /// </summary>
    [BsonElement("attention")]
    public List<WorkoutAttentionNote> Attention { get; set; } = [];
}
