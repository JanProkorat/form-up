using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// Link from one workout block of a <see cref="SessionTemplate"/> to the library workout it was
/// copied from. Kept beside the blocks so plan contracts that embed <see cref="TrainingWorkout"/>
/// stay unchanged.
/// </summary>
public class SessionWorkoutSource
{
    /// <summary>
    /// The block this link belongs to (<see cref="TrainingWorkout.WorkoutId"/>).
    /// </summary>
    [BsonElement("workoutId")]
    public Guid WorkoutId { get; set; }

    /// <summary>
    /// The library workout the block was copied from. Null once the link is cut.
    /// </summary>
    [BsonElement("sourceWorkoutId")]
    [BsonIgnoreIfNull]
    public Guid? SourceWorkoutId { get; set; }

    /// <summary>
    /// Name of the source workout when it was linked.
    /// </summary>
    [BsonElement("sourceWorkoutName")]
    public string SourceWorkoutName { get; set; } = string.Empty;

    /// <summary>
    /// Hash of the source workout's content when it was linked.
    /// </summary>
    [BsonElement("sourceContentHash")]
    public string SourceContentHash { get; set; } = string.Empty;

    /// <summary>
    /// True when the block's content no longer matches <see cref="SourceContentHash"/>.
    /// </summary>
    [BsonElement("isChanged")]
    public bool IsChanged { get; set; }
}
