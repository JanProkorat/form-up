using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB document holding the full set of <see cref="TrainingTag"/> ids a coach has assigned to
/// one exercise — one document per (<see cref="OwnerUserId"/>, <see cref="ExerciseExternalId"/>).
/// </summary>
[BsonIgnoreExtraElements]
public class TrainingTagAssignment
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
    /// The tagged exercise's <see cref="Exercise.ExternalId"/>. The exercise may be the owner's
    /// own, a system exercise, or another coach's shared one — tagging is private metadata.
    /// </summary>
    [BsonElement("exerciseExternalId")]
    public Guid ExerciseExternalId { get; set; }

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
