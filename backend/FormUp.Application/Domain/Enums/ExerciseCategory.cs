namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Category of exercise.
/// </summary>
public enum ExerciseCategory
{
    /// <summary>Strength / resistance training (síla).</summary>
    Strength,

    /// <summary>Cardiovascular exercise (kardio).</summary>
    Cardio,

    /// <summary>Mobility / flexibility work (mobilita).</summary>
    Mobility,

    /// <summary>Technique / skill practice (technika).</summary>
    Technique,

    /// <summary>Warm-up exercise (zahřátí).</summary>
    Warmup,

    /// <summary>Core stability work (střed těla). Appended last: stored as an int.</summary>
    Core
}
