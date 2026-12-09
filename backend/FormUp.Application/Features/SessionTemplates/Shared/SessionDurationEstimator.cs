using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Estimates how long a session takes from its blocks. Pure, so every branch is unit-tested.
/// </summary>
internal static class SessionDurationEstimator
{
    private const int DefaultSetSeconds = 45;
    private const int DefaultRestSeconds = 60;

    /// <summary>
    /// Sum of all blocks and standalone exercises, rounded up to whole minutes. A block with no
    /// format of its own uses the session format; a standalone exercise defaults to Standard.
    /// </summary>
    public static int EstimateMinutes(
        WorkoutFormat sessionFormat,
        WodConfig? sessionConfig,
        IEnumerable<TrainingWorkout> workouts,
        IEnumerable<SessionExercise> standaloneExercises)
    {
        var seconds = 0L;

        foreach (var workout in workouts)
        {
            var inherits = workout.Format is null;
            seconds += BlockSeconds(
                workout.Format ?? sessionFormat,
                inherits ? sessionConfig : workout.FormatConfig,
                workout.Exercises);
        }

        foreach (var exercise in standaloneExercises)
        {
            seconds += BlockSeconds(exercise.Format ?? WorkoutFormat.Standard, exercise.FormatConfig, [exercise]);
        }

        return (int)((seconds + 59) / 60);
    }

    /// <summary>
    /// Minutes computed from the template's own blocks.
    /// </summary>
    public static int EstimateMinutes(SessionTemplate template) =>
        EstimateMinutes(template.Format, template.FormatConfig, template.Workouts, template.StandaloneExercises);

    /// <summary>
    /// Minutes computed from a plan session's own blocks; a null session format means Standard.
    /// </summary>
    public static int EstimateMinutes(TrainingSession session) =>
        EstimateMinutes(session.Format ?? WorkoutFormat.Standard, session.FormatConfig, session.Workouts, session.StandaloneExercises);

    /// <summary>
    /// The stored computed minutes, or a fresh estimate for a document written before they were stored.
    /// </summary>
    public static int ComputedOrEstimate(SessionTemplate template) =>
        template.ComputedDurationMinutes ?? EstimateMinutes(template);

    /// <summary>
    /// Seconds for one block. Timed formats use their config; a missing config value falls back
    /// to the sets-and-reps sum.
    /// </summary>
    internal static long BlockSeconds(WorkoutFormat format, WodConfig? config, IReadOnlyCollection<SessionExercise> exercises)
    {
        var configured = format switch
        {
            WorkoutFormat.AMRAP or WorkoutFormat.ForTime => (long?)config?.TimeCapSeconds,
            WorkoutFormat.EMOM => Multiply(config?.IntervalSeconds, config?.TotalRounds),
            WorkoutFormat.Tabata => Multiply(Add(config?.WorkSeconds, config?.RestSeconds), config?.TotalRounds),
            _ => null
        };

        return configured ?? SetsSeconds(exercises);
    }

    private static long SetsSeconds(IEnumerable<SessionExercise> exercises) =>
        exercises.Sum(exercise => exercise.Sets.Sum(set =>
            (long)(set.DurationSeconds ?? DefaultSetSeconds)
            + (set.RestSeconds ?? exercise.RestSeconds ?? DefaultRestSeconds)));

    private static long? Multiply(long? left, long? right) => left.HasValue && right.HasValue ? left * right : null;

    private static long? Add(long? left, long? right) => left.HasValue && right.HasValue ? left + right : null;
}
