using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// A flag on a session template telling its owner that an exercise or workout change needs a look.
/// </summary>
public class SessionAttentionNote
{
    /// <summary>Why the session needs attention.</summary>
    [BsonElement("reason")]
    [BsonRepresentation(BsonType.String)]
    public SessionAttentionReason Reason { get; set; }

    /// <summary>Name of the exercise the note is about; null for workout notes.</summary>
    [BsonElement("exerciseName")]
    [BsonIgnoreIfNull]
    public string? ExerciseName { get; set; }

    /// <summary>Name of the workout the note is about; null for exercise notes.</summary>
    [BsonElement("workoutName")]
    [BsonIgnoreIfNull]
    public string? WorkoutName { get; set; }

    /// <summary>The copy the note is about. Set for <see cref="SessionAttentionReason.ExerciseCopied"/> only.</summary>
    [BsonElement("copyId")]
    [BsonIgnoreIfNull]
    public Guid? CopyId { get; set; }

    /// <summary>When the note was added (UTC).</summary>
    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }
}
