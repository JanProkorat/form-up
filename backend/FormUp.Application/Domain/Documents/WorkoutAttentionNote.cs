using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// A flag on a workout telling its owner that an exercise change needs a look.
/// </summary>
public class WorkoutAttentionNote
{
    /// <summary>Why the workout needs attention.</summary>
    [BsonElement("reason")]
    [BsonRepresentation(BsonType.String)]
    public WorkoutAttentionReason Reason { get; set; }

    /// <summary>Name of the exercise the note is about.</summary>
    [BsonElement("exerciseName")]
    public string ExerciseName { get; set; } = string.Empty;

    /// <summary>The copy the note is about. Set for <see cref="WorkoutAttentionReason.ExerciseCopied"/> only.</summary>
    [BsonElement("copyId")]
    [BsonIgnoreIfNull]
    public Guid? CopyId { get; set; }

    /// <summary>When the note was added (UTC).</summary>
    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
