using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.SessionTemplates.Shared;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Pure calculations behind the template library's list columns.
/// </summary>
internal static class TrainingPlanTemplateStats
{
    /// <summary>
    /// Training days per week: the explicit day count when set, otherwise the number of distinct
    /// weekdays holding at least one session across all weeks.
    /// </summary>
    public static int ComputeDaysPerWeek(IReadOnlyCollection<int> trainingDays, IEnumerable<TrainingTemplateWeek> weeks) =>
        trainingDays.Count > 0
            ? trainingDays.Count
            : weeks
                .SelectMany(week => week.Days)
                .Where(day => day.Sessions.Count > 0)
                .Select(day => day.DayOfWeek)
                .Distinct()
                .Count();

    /// <summary>
    /// Rounded mean estimated minutes over every session of every week; null when there are none.
    /// </summary>
    public static int? ComputeAvgSessionMinutes(IEnumerable<TrainingTemplateWeek> weeks)
    {
        var minutes = weeks
            .SelectMany(week => week.Days)
            .SelectMany(day => day.Sessions)
            .Select(session => SessionDurationEstimator.EstimateMinutes(
                session.Format ?? WorkoutFormat.Standard,
                session.FormatConfig,
                session.Workouts,
                session.StandaloneExercises))
            .ToList();

        return minutes.Count == 0 ? null : (int)Math.Round(minutes.Average(), MidpointRounding.AwayFromZero);
    }

    /// <summary>
    /// Distinct, sorted copy of the supplied weekdays; empty for null.
    /// </summary>
    public static List<int> NormalizeTrainingDays(IEnumerable<int>? trainingDays) =>
        trainingDays is null ? [] : trainingDays.Distinct().Order().ToList();

    /// <summary>
    /// Weekdays that hold at least one session across the weeks, sorted.
    /// </summary>
    public static List<int> DaysWithSessions(IEnumerable<TrainingTemplateWeek> weeks) =>
        weeks
            .SelectMany(week => week.Days)
            .Where(day => day.Sessions.Count > 0)
            .Select(day => day.DayOfWeek)
            .Distinct()
            .Order()
            .ToList();
}
