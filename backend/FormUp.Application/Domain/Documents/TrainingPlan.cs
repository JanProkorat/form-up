using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB document representing a training plan assigned to a client by a trainer.
/// </summary>
/// <remarks>
/// Tolerates a legacy root-level <c>datePublished</c> element: commit e2a62a6c (#1015)
/// removed this property from both plan documents, so any TrainingPlan written before
/// that change carries the same orphaned element as NutritionPlan. Cost: a mistyped or
/// renamed root <c>[BsonElement]</c> also stops throwing and silently reads its property's
/// initializer instead — for <see cref="Version"/> (<c>= 1</c>) that turns a loud
/// <see cref="FormatException"/> into a permanent optimistic-concurrency 409.
/// </remarks>
[BsonIgnoreExtraElements]
public class TrainingPlan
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
    /// The client this plan belongs to (matches <c>ApplicationUser.Id</c> — #840; the prior
    /// use of <c>ClientProfile.PublicId</c> was incidental and has been migrated away).
    /// </summary>
    [BsonElement("clientId")]
    public Guid ClientId { get; set; }

    /// <summary>
    /// The trainer who created this plan (matches ApplicationUser.Id).
    /// </summary>
    [BsonElement("trainerId")]
    public Guid TrainerId { get; set; }

    /// <summary>
    /// Display name of the plan (e.g. "Hypertrophy — March 2026").
    /// </summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional description of the training plan.
    /// </summary>
    [BsonElement("description")]
    [BsonIgnoreIfNull]
    public string? Description { get; set; }

    /// <summary>
    /// Current plan status (Draft, Active, Archived).
    /// </summary>
    [BsonElement("status")]
    [BsonRepresentation(BsonType.String)]
    public TrainingPlanStatus Status { get; set; } = TrainingPlanStatus.Draft;

    /// <summary>
    /// Weeks in the plan.
    /// </summary>
    [BsonElement("weeks")]
    public List<TrainingWeek> Weeks { get; set; } = [];

    /// <summary>
    /// Primary fitness goal for this plan period.
    /// When set, read sites prefer this value over the client's onboarding baseline.
    /// </summary>
    [BsonElement("goal")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.String)]
    public PrimaryGoal? Goal { get; set; }

    /// <summary>
    /// Target body weight in kilograms for this plan period.
    /// When set, read sites prefer this value over the client's onboarding baseline.
    /// </summary>
    [BsonElement("targetWeightKg")]
    [BsonIgnoreIfNull]
    public decimal? TargetWeightKg { get; set; }

    /// <summary>
    /// Optimistic concurrency version. Incremented on each update.
    /// </summary>
    [BsonElement("version")]
    public int Version { get; set; } = 1;

    /// <summary>
    /// When this plan was created.
    /// </summary>
    [BsonElement("dateCreated")]
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When this plan was last updated.
    /// </summary>
    [BsonElement("dateUpdated")]
    [BsonIgnoreIfNull]
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// When this plan was marked as completed by the professional.
    /// </summary>
    [BsonElement("dateCompleted")]
    [BsonIgnoreIfNull]
    public DateTime? DateCompleted { get; set; }

    /// <summary>
    /// The Monday when Week 1 begins. Stored as midnight UTC. Null until set.
    /// </summary>
    [BsonElement("startDate")]
    [BsonIgnoreIfNull]
    public DateTime? StartDate { get; set; }

    /// <summary>
    /// Optional cross-database reference to a QuestionnaireResponse (PostgreSQL PublicId).
    /// Links this plan to the questionnaire the client filled out for this specific plan cycle.
    /// </summary>
    [BsonElement("questionnaireResponseId")]
    [BsonIgnoreIfNull]
    public Guid? QuestionnaireResponseId { get; set; }

    /// <summary>
    /// Public id of the <see cref="TrainingPlanTemplate"/> this plan was instantiated from.
    /// Null for plans created from scratch.
    /// </summary>
    [BsonElement("sourceTemplateId")]
    [BsonIgnoreIfNull]
    public Guid? SourceTemplateId { get; set; }

    /// <summary>
    /// Difficulty level of the plan. Null when the coach never set it.
    /// </summary>
    [BsonElement("difficulty")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.String)]
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the coach intends the client to train on; distinct and
    /// sorted. Empty when the coach never set them.
    /// </summary>
    [BsonElement("trainingDays")]
    public List<int> TrainingDays { get; set; } = [];
}
