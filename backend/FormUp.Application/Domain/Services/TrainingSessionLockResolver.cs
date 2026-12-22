using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Decides which sessions of a training plan the coach may no longer change: those the client finished
/// or started, and those on days before the client's local today.
/// </summary>
public static class TrainingSessionLockResolver
{
    /// <summary>
    /// One verdict per stored session, in draft and published weeks alike. Finished wins over Started,
    /// which wins over DayPassed.
    /// </summary>
    /// <param name="plan">The stored plan.</param>
    /// <param name="executions">The plan's client's records for the plan's sessions.</param>
    /// <param name="activeLocks">Unexpired session locks for the plan's sessions.</param>
    /// <param name="clientToday">Today in the client's time zone.</param>
    public static List<TrainingSessionLock> Resolve(
        TrainingPlan plan,
        IEnumerable<SessionExecution> executions,
        IEnumerable<SessionLock> activeLocks,
        DateOnly clientToday)
    {
        var executionsBySession = executions
            .Where(execution => execution.SessionId.HasValue)
            .ToLookup(execution => execution.SessionId!.Value);
        var liveSessionIds = activeLocks
            .Where(sessionLock => sessionLock is { Type: LockType.Live, Holder: LockHolder.Client })
            .Select(sessionLock => sessionLock.SessionId)
            .ToHashSet();
        var locks = new List<TrainingSessionLock>();

        foreach (var week in plan.Weeks)
        {
            foreach (var day in week.Days)
            {
                var date = PlanMealLockResolver.DayDate(plan.StartDate, week.WeekNumber, day.DayOfWeek);
                var isPast = PlanMealLockResolver.IsPastDay(plan.StartDate, week.WeekNumber, day.DayOfWeek, clientToday);

                foreach (var session in day.Sessions)
                {
                    var records = executionsBySession[session.SessionId].ToList();
                    var state = records.Any(record => record.IsSessionComplete(session)) ? SessionEditLockState.Finished
                        : records.Any(record => record.HasRecordedWork()) || liveSessionIds.Contains(session.SessionId)
                            ? SessionEditLockState.Started
                        : isPast ? SessionEditLockState.DayPassed
                        : SessionEditLockState.Open;

                    locks.Add(new TrainingSessionLock(session, week.WeekNumber, day.DayOfWeek, date, state));
                }
            }
        }

        return locks;
    }
}
