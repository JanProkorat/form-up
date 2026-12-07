using FormUp.Application.Features.Exercises.Shared;

namespace FormUp.Application.Features.Exercises.SaveWorkoutExerciseCopy;

/// <summary>
/// The new exercise and the workouts and sessions that now link to it.
/// </summary>
public class SaveWorkoutExerciseCopyResponse
{
    /// <summary>The new exercise, owned by the caller and private (Mine).</summary>
    public ExerciseSummary Exercise { get; set; } = new();

    /// <summary>Public ids of the caller's workouts that were relinked to the new exercise.</summary>
    public List<Guid> WorkoutIds { get; set; } = [];

    /// <summary>Public ids of the caller's sessions that were relinked to the new exercise.</summary>
    public List<Guid> SessionIds { get; set; } = [];
}
