using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Tests.Services;

/// <summary>
/// Unit tests for <see cref="TrainingSessionLockResolver"/>.
/// </summary>
public class TrainingSessionLockResolverTests
{
    private static readonly DateTime Start = new(2026, 3, 2, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateOnly Monday = new(2026, 3, 2);

    private readonly Guid _exerciseId = Guid.NewGuid();
    private readonly Guid _otherExerciseId = Guid.NewGuid();
    private readonly Guid _sessionId = Guid.NewGuid();

    [Theory]
    // record,       lock,      today offset, expected
    [InlineData("none", "none", 0, SessionEditLockState.Open)]
    [InlineData("untouched", "none", 0, SessionEditLockState.Open)]
    [InlineData("none", "editing", 0, SessionEditLockState.Open)]
    [InlineData("partial", "none", 0, SessionEditLockState.Started)]
    [InlineData("none", "live", 0, SessionEditLockState.Started)]
    [InlineData("completed", "live", 0, SessionEditLockState.Finished)]
    [InlineData("none", "none", 1, SessionEditLockState.DayPassed)]
    [InlineData("partial", "none", 1, SessionEditLockState.Started)]
    [InlineData("completed", "none", 1, SessionEditLockState.Finished)]
    [InlineData("completed-and-partial", "none", 0, SessionEditLockState.Finished)]
    public void Resolve_PicksTheStrongestState(
        string record, string sessionLock, int todayOffset, SessionEditLockState expected)
    {
        var executions = record switch
        {
            "none" => new List<SessionExecution>(),
            "untouched" => [Execution()],
            "partial" => [Execution(done: _exerciseId)],
            "completed" => [Execution(SessionExecutionStatus.Completed)],
            _ => [Execution(done: _exerciseId), Execution(SessionExecutionStatus.Completed)]
        };
        List<SessionLock> locks = sessionLock switch
        {
            "live" => [new SessionLock { SessionId = _sessionId, Holder = LockHolder.Client, Type = LockType.Live }],
            "editing" => [new SessionLock { SessionId = _sessionId, Holder = LockHolder.Coach, Type = LockType.Editing }],
            _ => []
        };

        var verdict = TrainingSessionLockResolver
            .Resolve(Plan(Start), executions, locks, Monday.AddDays(todayOffset))
            .Should().ContainSingle().Subject;

        verdict.State.Should().Be(expected);
        verdict.IsLocked.Should().Be(expected != SessionEditLockState.Open);
        verdict.Date.Should().Be(Monday);
    }

    [Fact]
    public void Resolve_PlanWithoutStartDate_HasNoPassedDays()
    {
        var verdict = TrainingSessionLockResolver.Resolve(Plan(null), [], [], Monday.AddYears(1)).Single();

        verdict.State.Should().Be(SessionEditLockState.Open);
        verdict.Date.Should().BeNull();
    }

    private SessionExecution Execution(
        SessionExecutionStatus status = SessionExecutionStatus.Partial, Guid? done = null) => new()
    {
        SessionId = _sessionId,
        Status = status,
        CompletedExerciseInstanceIds = done is { } id ? [id] : []
    };

    private TrainingPlan Plan(DateTime? startDate) => new()
    {
        StartDate = startDate,
        Weeks =
        [
            new TrainingWeek
            {
                WeekNumber = 1,
                Days =
                [
                    new TrainingDay
                    {
                        DayOfWeek = 1,
                        Sessions =
                        [
                            new TrainingSession
                            {
                                SessionId = _sessionId,
                                StandaloneExercises =
                                [
                                    new SessionExercise { ExerciseId = _exerciseId },
                                    new SessionExercise { ExerciseId = _otherExerciseId }
                                ]
                            }
                        ]
                    }
                ]
            }
        ]
    };
}
