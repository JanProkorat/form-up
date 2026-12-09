using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FluentAssertions;

namespace FormUp.Tests.Services;

/// <summary>
/// Unit tests for <see cref="TrainingPlanTemplateStats"/>: the days-per-week rule and the
/// average session minutes.
/// </summary>
public class TrainingPlanTemplateStatsTests
{
    private static TrainingSession TimedSession(int intervalSeconds, int rounds) => new()
    {
        SessionId = Guid.NewGuid(),
        Name = "Session",
        Order = 1,
        Format = WorkoutFormat.EMOM,
        FormatConfig = new WodConfig { IntervalSeconds = intervalSeconds, TotalRounds = rounds },
        // The workout inherits the session format, which is what the estimator times.
        Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Order = 0, Name = "Main" }]
    };

    private static TrainingTemplateWeek Week(params (int Day, TrainingSession[] Sessions)[] days) => new()
    {
        WeekNumber = 1,
        Days = Enumerable.Range(1, 7)
            .Select(dayOfWeek => new TrainingDay
            {
                DayOfWeek = dayOfWeek,
                Sessions = [.. days.Where(d => d.Day == dayOfWeek).SelectMany(d => d.Sessions)]
            })
            .ToList()
    };

    [Fact]
    public void ComputeDaysPerWeek_ExplicitTrainingDays_UsesTheirCount()
    {
        var weeks = new List<TrainingTemplateWeek> { Week((1, [TimedSession(60, 5)])) };

        TrainingPlanTemplateStats.ComputeDaysPerWeek([1, 3, 5], weeks).Should().Be(3);
    }

    [Fact]
    public void ComputeDaysPerWeek_NoTrainingDays_CountsDistinctWeekdaysWithSessionsAcrossWeeks()
    {
        var weeks = new List<TrainingTemplateWeek>
        {
            Week((1, [TimedSession(60, 5)]), (3, [TimedSession(60, 5)])),
            Week((1, [TimedSession(60, 5)]), (5, [TimedSession(60, 5)]))
        };

        TrainingPlanTemplateStats.ComputeDaysPerWeek([], weeks).Should().Be(3);
    }

    [Fact]
    public void ComputeDaysPerWeek_NoTrainingDaysAndNoSessions_IsZero()
    {
        TrainingPlanTemplateStats.ComputeDaysPerWeek([], [Week()]).Should().Be(0);
    }

    [Fact]
    public void ComputeAvgSessionMinutes_NoSessions_IsNull()
    {
        TrainingPlanTemplateStats.ComputeAvgSessionMinutes([Week()]).Should().BeNull();
    }

    [Fact]
    public void ComputeAvgSessionMinutes_MeanOfSessionsRoundedAwayFromZero()
    {
        // 10 min and 15 min -> mean 12.5 -> 13
        var weeks = new List<TrainingTemplateWeek>
        {
            Week((1, [TimedSession(60, 10)]), (2, [TimedSession(60, 15)]))
        };

        TrainingPlanTemplateStats.ComputeAvgSessionMinutes(weeks).Should().Be(13);
    }

    [Fact]
    public void NormalizeTrainingDays_DistinctAndSorted_NullIsEmpty()
    {
        TrainingPlanTemplateStats.NormalizeTrainingDays([5, 1, 5, 3]).Should().Equal(1, 3, 5);
        TrainingPlanTemplateStats.NormalizeTrainingDays(null).Should().BeEmpty();
    }

    [Fact]
    public void DaysWithSessions_ReturnsSortedDistinctWeekdaysHoldingSessions()
    {
        var weeks = new List<TrainingTemplateWeek>
        {
            Week((5, [TimedSession(60, 5)]), (2, [TimedSession(60, 5)])),
            Week((2, [TimedSession(60, 5)]))
        };

        TrainingPlanTemplateStats.DaysWithSessions(weeks).Should().Equal(2, 5);
    }
}
