using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// MongoDB document representing a coach-private training tag. Owned by a single
/// <see cref="Entities.ApplicationUser"/> (a trainer) — never shared across coaches.
/// </summary>
[BsonIgnoreExtraElements]
public class TrainingTag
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
    /// Owning trainer — matches <c>ApplicationUser.Id</c> (the UserId claim).
    /// </summary>
    [BsonElement("ownerUserId")]
    public Guid OwnerUserId { get; set; }

    /// <summary>
    /// Tag label.
    /// </summary>
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Trimmed, lowercased <see cref="Name"/> — backs the case-insensitive per-owner uniqueness
    /// index so "Mobility" and "mobility" collide.
    /// </summary>
    [BsonElement("normalizedName")]
    public string NormalizedName { get; set; } = string.Empty;

    /// <summary>
    /// Incremented on every rename. Audit-only — no endpoint gates a write on a stale value.
    /// </summary>
    [BsonElement("version")]
    public int Version { get; set; } = 1;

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
