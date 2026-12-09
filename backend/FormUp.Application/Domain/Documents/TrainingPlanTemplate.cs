using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB root aggregate representing a reusable training plan template a trainer can
/// instantiate into a new client's <see cref="TrainingPlan"/>, or share for another trainer to
/// copy into their own library (#856 sharing-library model — see <see cref="ILibraryDocument"/>
/// for the shared guard/search contract).
/// </summary>
public class TrainingPlanTemplate : ILibraryDocument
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
    /// The trainer who owns this template (matches <c>ApplicationUser.Id</c>).
    /// </summary>
    [BsonElement("ownerId")]
    public Guid OwnerId { get; set; }

    /// <summary>
    /// Display name of the template.
    /// </summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional free-text description.
    /// </summary>
    [BsonElement("description")]
    [BsonIgnoreIfNull]
    public string? Description { get; set; }

    /// <summary>
    /// Primary fitness goal this template targets — the "similar problems" search filter.
    /// </summary>
    [BsonElement("goal")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.String)]
    public TrainingTemplateGoal? Goal { get; set; }

    /// <summary>
    /// Difficulty level this template targets — the "similar limitations" search filter.
    /// Training templates carry this where nutrition templates carry DietaryStyle: dietary
    /// style is meaningless for a training plan.
    /// </summary>
    [BsonElement("difficulty")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.String)]
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Weeks in the template. Slim <see cref="TrainingTemplateWeek"/> shape — no per-week
    /// publish state (meaningless outside a client plan).
    /// </summary>
    [BsonElement("weeks")]
    public List<TrainingTemplateWeek> Weeks { get; set; } = [];

    /// <summary>
    /// Denormalized week count, server-computed from <see cref="Weeks"/> on every write path
    /// (create, update, from-plan, copy) — never persisted as caller-supplied. Used for the
    /// library column, sort, and search filter.
    /// </summary>
    [BsonElement("weekCount")]
    public int WeekCount { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the coach intends this template to train on; distinct
    /// and sorted. Empty when the coach never set them — absent in older documents.
    /// </summary>
    [BsonElement("trainingDays")]
    public List<int> TrainingDays { get; set; } = [];

    /// <summary>
    /// Denormalized training days per week, server-computed on every write path (create, update,
    /// copy, from-plan). <see cref="TrainingDays"/>.Count when that list is non-empty, otherwise
    /// the number of distinct weekdays that hold at least one session across all weeks.
    /// 0 for older documents written before the field existed.
    /// </summary>
    [BsonElement("daysPerWeek")]
    public int DaysPerWeek { get; set; }

    /// <summary>
    /// Who can read this entry besides its owner. No initializer — a field-absent document
    /// deserializes to <see cref="LibraryVisibility.Private"/>, the CLR default and the safe
    /// fallback.
    /// </summary>
    [BsonElement("visibility")]
    [BsonRepresentation(BsonType.String)]
    public LibraryVisibility Visibility { get; set; }

    /// <summary>
    /// When this template was created. Set from the injected <c>TimeProvider</c>, never
    /// <c>DateTime.UtcNow</c>. Primary sort key for library search (see
    /// <see cref="Services.LibrarySearchHelper"/>).
    /// </summary>
    [BsonElement("dateCreated")]
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When this template was last updated. Set from the injected <c>TimeProvider</c>.
    /// </summary>
    [BsonElement("dateUpdated")]
    [BsonIgnoreIfNull]
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// Optimistic concurrency version. Incremented on each update.
    /// </summary>
    [BsonElement("version")]
    public int Version { get; set; } = 1;
}
