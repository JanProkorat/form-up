using FastEndpoints;

namespace FormUp.Application.Features.Exercises.DeleteExercise;

/// <summary>
/// Request model for deleting a custom exercise.
/// </summary>
public class DeleteExerciseRequest
{
    /// <summary>
    /// The public identifier of the exercise to delete.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// Optimistic concurrency version, sent as the <c>version</c> query parameter. Must match the current document version.
    /// </summary>
    [QueryParam]
    public int Version { get; set; }
}
