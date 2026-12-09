namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Goal a training plan template targets. Superset of <see cref="PrimaryGoal"/> by name; the
/// trailing three values exist only on templates.
/// </summary>
public enum TrainingTemplateGoal
{
    /// <summary>
    /// Reduce body fat percentage.
    /// </summary>
    LoseFat,

    /// <summary>
    /// Increase lean muscle mass.
    /// </summary>
    GainMuscle,

    /// <summary>
    /// Simultaneously lose fat and gain muscle (body recomposition).
    /// </summary>
    Recomposition,

    /// <summary>
    /// Improve overall physical fitness and conditioning.
    /// </summary>
    Fitness,

    /// <summary>
    /// Improve general health and wellbeing.
    /// </summary>
    Health,

    /// <summary>
    /// Hold current weight and body composition.
    /// </summary>
    Maintain,

    /// <summary>
    /// Fuel athletic performance and training output.
    /// </summary>
    Performance,

    /// <summary>
    /// Build maximal strength.
    /// </summary>
    Strength,

    /// <summary>
    /// Build endurance capacity.
    /// </summary>
    Endurance,

    /// <summary>
    /// Improve mobility and flexibility.
    /// </summary>
    Mobility
}
