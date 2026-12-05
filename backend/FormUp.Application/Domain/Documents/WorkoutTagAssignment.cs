using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB document holding the full set of <see cref="TrainingTag"/> ids a trainer has assigned to
/// one workout template — one document per (<see cref="OwnerUserId"/>, <see cref="WorkoutExternalId"/>)
/// pair. Tags are the tagging trainer's private metadata, also on another trainer's public workout.
/// </summary>
[BsonIgnoreExtraElements]
public class WorkoutTagAssignment
{
    /// <summary>
    /// MongoDB internal identifier.
    /// </summary>
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public ObjectId Id { get; set; }

    /// <summary>
    /// Owning trainer — matches <c>ApplicationUser.Id</c>. Scopes every read and write.
    /// </summary>
    [BsonElement("ownerUserId")]
    public Guid OwnerUserId { get; set; }

    /// <summary>
    /// The tagged workout's <see cref="WorkoutTemplate.ExternalId"/>.
    /// </summary>
    [BsonElement("workoutExternalId")]
    public Guid WorkoutExternalId { get; set; }

    /// <summary>
    /// The full set of <see cref="TrainingTag.ExternalId"/> values currently assigned. Replaced
    /// wholesale on every write.
    /// </summary>
    [BsonElement("tagIds")]
    public List<Guid> TagIds { get; set; } = [];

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
}
