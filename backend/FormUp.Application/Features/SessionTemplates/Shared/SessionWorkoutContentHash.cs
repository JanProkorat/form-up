using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// Hashes the part of a workout a session block can carry, so a block and its source workout can be
/// compared. Slots, goal, superset group, rep ranges and absolute order are left out because a
/// session cannot carry them.
/// </summary>
internal static class SessionWorkoutContentHash
{
    /// <summary>Hash of a session workout block.</summary>
    public static string ForBlock(TrainingWorkout block) =>
        Compute(block.Format, block.FormatConfig, block.Notes, block.Exercises);

    /// <summary>Hash of a library workout.</summary>
    public static string ForSource(WorkoutTemplate source) =>
        Compute(source.DefaultFormat, source.DefaultFormatConfig, source.Notes, source.DefaultExercises);

    private static string Compute(
        WorkoutFormat? format, WodConfig? config, string? notes, IEnumerable<SessionExercise> exercises)
    {
        var effectiveFormat = format ?? WorkoutFormat.Standard;
        var text = new StringBuilder();

        text.Append(effectiveFormat).Append('|');
        AppendConfig(text, effectiveFormat == WorkoutFormat.Standard ? null : config);
        text.Append('|').Append(notes).Append('\n');

        foreach (var exercise in exercises.OrderBy(e => e.Order))
        {
            var exerciseFormat = exercise.Format ?? WorkoutFormat.Standard;

            text.Append(exercise.ExerciseExternalId).Append('|')
                .Append(exercise.MovementType).Append('|')
                .Append(exercise.RestSeconds).Append('|')
                .Append(exercise.Notes).Append('|')
                .Append(exerciseFormat).Append('|');
            AppendConfig(text, exerciseFormat == WorkoutFormat.Standard ? null : exercise.FormatConfig);
            text.Append('\n');

            foreach (var set in exercise.Sets.OrderBy(s => s.SetNumber))
            {
                text.Append(set.Type).Append(',')
                    .Append(set.Reps).Append(',')
                    .Append(set.WeightKg?.ToString(CultureInfo.InvariantCulture)).Append(',')
                    .Append(set.DurationSeconds).Append(',')
                    .Append(set.Rpe?.ToString(CultureInfo.InvariantCulture)).Append(',')
                    .Append(set.DistanceMeters?.ToString(CultureInfo.InvariantCulture)).Append(',')
                    .Append(set.RestSeconds).Append('\n');
            }
        }

        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text.ToString())));
    }

    private static void AppendConfig(StringBuilder text, WodConfig? config)
    {
        if (config is null)
        {
            return;
        }

        text.Append(config.TimeCapSeconds).Append(',')
            .Append(config.IntervalSeconds).Append(',')
            .Append(config.TotalRounds).Append(',')
            .Append(config.WorkSeconds).Append(',')
            .Append(config.RestSeconds);
    }
}
