using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// A flag telling a session's owner that an exercise or workout change needs a look.
/// </summary>
public class SessionAttentionDto
{
    /// <summary>Why the session needs attention.</summary>
    public SessionAttentionReason Reason { get; set; }

    /// <summary>Name of the exercise the note is about, when it is about one.</summary>
    public string? ExerciseName { get; set; }

    /// <summary>Name of the workout the note is about, when it is about one.</summary>
    public string? WorkoutName { get; set; }

    /// <summary>The copy the note is about. Set for ExerciseCopied only.</summary>
    public Guid? CopyId { get; set; }

    /// <summary>When the note was added (UTC).</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>Maps a stored note to the DTO.</summary>
    public static SessionAttentionDto FromDocument(SessionAttentionNote note) => new()
    {
        Reason = note.Reason,
        ExerciseName = note.ExerciseName,
        WorkoutName = note.WorkoutName,
        CopyId = note.CopyId,
        CreatedAt = note.CreatedAt
    };
}
