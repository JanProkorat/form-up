namespace FormUp.Application.Domain.Enums;

/// <summary>
/// What the client records when finishing a workout. A null scoring on <c>WodConfig</c> means
/// whatever the workout's format recorded before this choice existed.
/// </summary>
public enum WorkoutScoring
{
    /// <summary>Weight and reps per set (Standard).</summary>
    Sets,

    /// <summary>Total time taken.</summary>
    Time,

    /// <summary>Completed rounds plus extra reps.</summary>
    RoundsAndReps,

    /// <summary>Reps in each round (EMOM and Tabata).</summary>
    RepsPerRound,

    /// <summary>No score, only completion.</summary>
    None
}
