using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// A flag telling a workout's owner that an exercise change needs a look.
/// </summary>
public class WorkoutAttentionDto
{
    /// <summary>Why the workout needs attention.</summary>
    public WorkoutAttentionReason Reason { get; set; }

    /// <summary>Name of the exercise the note is about.</summary>
    public string ExerciseName { get; set; } = string.Empty;

    /// <summary>The copy the note is about. Set for ExerciseCopied only.</summary>
    public Guid? CopyId { get; set; }

    /// <summary>When the note was added (UTC).</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>Maps a stored note to the DTO.</summary>
    public static WorkoutAttentionDto FromDocument(WorkoutAttentionNote note) => new()
    {
        Reason = note.Reason,
        ExerciseName = note.ExerciseName,
        CopyId = note.CopyId,
        CreatedAt = note.CreatedAt
    };
}
