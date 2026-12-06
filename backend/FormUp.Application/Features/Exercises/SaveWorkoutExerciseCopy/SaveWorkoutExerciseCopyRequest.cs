namespace FormUp.Application.Features.Exercises.SaveWorkoutExerciseCopy;

/// <summary>
/// Request for saving a workout's exercise copy as the caller's own exercise.
/// </summary>
public class SaveWorkoutExerciseCopyRequest
{
    /// <summary>Route parameter: the copy to save, from a workout's <c>exerciseCopies</c>.</summary>
    public Guid CopyId { get; set; }
}
