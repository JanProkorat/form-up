using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Domain.Extensions;

/// <summary>
/// Extension methods for <see cref="SessionExecution"/> session-level completeness checks.
/// Mirrors the retired <c>TrainingCompletionExtensions</c>, with one simplification: since a
/// finished live workout (formerly a separate <c>WorkoutLog.IsCompleted</c> signal) and the
/// checkbox completion flags now live on the SAME document, "is this session/workout done" no
/// longer needs an externally-supplied <c>hasCompletedWorkoutLog</c> boolean — it's read straight
/// off <see cref="SessionExecution.Status"/>.
/// </summary>
/// <remarks>
/// #857 phase 3b: <see cref="SessionExecution.CompletedExerciseInstanceIds"/> holds
/// <see cref="SessionExercise.ExerciseId"/> instance values, which already disambiguate two
/// occurrences of the same catalog exercise (in one workout, across workouts, or standalone vs.
/// nested) — so a flat membership check is sufficient and correct. This removes the need for the
/// retired per-workout "effective" backfill map that the pre-#857-phase-3b
/// <c>CompletedExerciseIdsBySection</c> dictionary required.
/// </remarks>
public static class SessionExecutionExtensions
{
    /// <summary>
    /// Idempotency-only short-circuit — NOT the placement-exact completion rule (see
    /// <see cref="ResolveCompletedInstanceIds"/> for that one). Returns <c>true</c> when the session
    /// is fully done: either <see cref="SessionExecution.Status"/> is already
    /// <see cref="SessionExecutionStatus.Completed"/> (a finished live workout implies every workout
    /// is done), or every workout and standalone exercise in <paramref name="session"/> is
    /// individually complete per the checkbox flags (see <see cref="IsWorkoutComplete"/>).
    /// </summary>
    /// <remarks>
    /// Deliberately Performance-blind and deliberately left unchanged by #938 — it never inspects
    /// <see cref="SessionExecution.Performance"/>, only <see cref="SessionExecution.Status"/> and the
    /// flat checkbox-driven <see cref="SessionExecution.CompletedExerciseInstanceIds"/> list. Its
    /// call sites (<c>TrainingSessionLockResolver</c>, <c>ComplianceService</c>,
    /// <c>GetTrainingPlanEndpoint</c>,
    /// <c>TrainingProgressBroadcaster</c>, and the <c>MarkSessionComplete</c>/<c>MarkWholeDayComplete</c>
    /// idempotency checks) use it purely to decide "has this already been fully marked done" or to
    /// gate a business rule (session locks, compliance percentage) that must NOT silently move when
    /// the placement-exact read model changes. Folding Performance-awareness in here would move
    /// compliance percentages — a separate, un-reviewed decision, not a refactor.
    /// </remarks>
    /// <param name="execution">The execution document to test. Must not be null.</param>
    /// <param name="session">The session definition. Must not be null.</param>
    public static bool IsSessionComplete(this SessionExecution execution, TrainingSession session)
    {
        if (execution.Status == SessionExecutionStatus.Completed)
            return true;

        // Guard: a session with nothing programmed (no workouts, no standalone exercises) is
        // never complete. A session is written with at least one workout or one standalone
        // exercise (#857 phase 3a — enforced by UpdateTrainingPlanValidator), so zero of both
        // signals an abnormal/corrupt session definition.
        if (session.Workouts.Count == 0 && session.StandaloneExercises.Count == 0)
            return false;

        var completedInstanceIds = execution.CompletedExerciseInstanceIds;

        var workoutsComplete = session.Workouts.All(workout =>
            workout.Exercises.Count > 0
                ? workout.Exercises.All(e => completedInstanceIds.Contains(e.ExerciseId))
                : (execution.CompletedWorkoutIds ?? []).Contains(workout.WorkoutId));

        var standaloneComplete = session.StandaloneExercises.All(e => completedInstanceIds.Contains(e.ExerciseId));

        return workoutsComplete && standaloneComplete;
    }

    /// <summary>
    /// Returns <c>true</c> when the specified workout within the session is done:
    /// <list type="bullet">
    ///   <item><description>Signal 1 — <paramref name="execution"/>.Status is
    ///     <see cref="SessionExecutionStatus.Completed"/> (session-level completion implies every
    ///     workout is done).</description></item>
    ///   <item><description>Signal 2 — the checkbox flags record this specific workout as complete
    ///     (exercise-free workouts via <see cref="SessionExecution.CompletedWorkoutIds"/>;
    ///     exercise-bearing workouts via a direct
    ///     <see cref="SessionExecution.CompletedExerciseInstanceIds"/> membership check).</description></item>
    /// </list>
    /// </summary>
    public static bool IsWorkoutComplete(
        this SessionExecution? execution,
        TrainingSession session,
        TrainingWorkout workout)
    {
        if (execution is null) return false;

        // Signal 1: session-level completion implies all workouts are done.
        if (execution.Status == SessionExecutionStatus.Completed) return true;

        // Exercise-free workouts: completed via CompletedWorkoutIds.
        if (workout.Exercises.Count == 0)
            return (execution.CompletedWorkoutIds ?? []).Contains(workout.WorkoutId);

        // Exercise-bearing workouts: every exercise instance in this specific workout must be
        // present in the flat completed-instance list.
        return workout.Exercises.All(e => execution.CompletedExerciseInstanceIds.Contains(e.ExerciseId));
    }

    /// <summary>
    /// Every planned placement (<see cref="SessionExercise.ExerciseId"/>) the client completed: those ticked by
    /// hand, plus those whose matched logged block (<see cref="MatchLoggedBlocks"/>) has every set completed.
    /// </summary>
    /// <param name="execution">The execution document to resolve. Must not be null.</param>
    /// <param name="session">The session definition. Must not be null.</param>
    public static ISet<Guid> ResolveCompletedInstanceIds(this SessionExecution execution, TrainingSession session)
    {
        var completedInstanceIds = new HashSet<Guid>(execution.CompletedExerciseInstanceIds);

        if (execution.Performance is null)
        {
            return completedInstanceIds;
        }

        foreach (var (logged, placements) in session.MatchLoggedBlocks(execution.Performance))
        {
            if (logged.Sets.Any(s => s.CompletedAt is null))
            {
                continue;
            }

            completedInstanceIds.UnionWith(placements
                .Where(placement => logged.Sets.Count >= session.RequiredLoggedSets(placement))
                .Select(placement => placement.ExerciseId));
        }

        return completedInstanceIds;
    }

    /// <summary>
    /// Logged sets needed before <paramref name="placement"/> counts as done from Performance data:
    /// planned sets × rounds for a circuit (a Standard workout with <c>TotalRounds</c> of 2 or more,
    /// logged one set per round), else 0 so only the all-logged-sets-complete rule applies.
    /// </summary>
    public static int RequiredLoggedSets(this TrainingSession session, SessionExercise placement)
    {
        var workout = session.Workouts.FirstOrDefault(w => w.Exercises.Contains(placement));

        if (workout is null
            || (workout.Format ?? WorkoutFormat.Standard) != WorkoutFormat.Standard
            || workout.FormatConfig?.TotalRounds is not >= 2)
        {
            return 0;
        }

        return placement.Sets.Count * workout.FormatConfig.TotalRounds.Value;
    }

    /// <summary>
    /// Resolves a Performance-side <see cref="LoggedWorkout.WorkoutId"/> to the key used by
    /// <see cref="MatchLoggedBlocks"/>: the same id when it matches a real nested
    /// <see cref="TrainingWorkout"/> in <paramref name="session"/>, else <c>null</c> — the shape the
    /// legacy single-workout fallback id (<c>UpdateWorkoutEndpoint</c>'s WorkoutId assigned when the
    /// client sends none) takes.
    /// </summary>
    public static Guid? ResolveLoggedWorkoutKey(this TrainingSession session, Guid loggedWorkoutId) =>
        session.Workouts.Any(w => w.WorkoutId == loggedWorkoutId) ? loggedWorkoutId : null;

    /// <summary>
    /// Pairs every logged block that has sets with the planned placement(s) it belongs to. A log carries no
    /// placement id, so repeated blocks of one exercise are matched by position, as the app does when it restores a
    /// log. When the logged workout is unknown and some copies are missing, a block belongs to every copy.
    /// </summary>
    public static IEnumerable<(WorkoutExercise Logged, IReadOnlyList<SessionExercise> Placements)> MatchLoggedBlocks(
        this TrainingSession session, SessionExecutionPerformance performance)
    {
        var placements = session.Workouts
            .SelectMany(w => w.Exercises
                .OrderBy(e => e.Order)
                .Select(e => (Exercise: e, WorkoutId: (Guid?)w.WorkoutId, SessionOrder: w.Order)))
            .Concat(session.StandaloneExercises
                .Select(e => (Exercise: e, WorkoutId: (Guid?)null, SessionOrder: e.Order)))
            .OrderBy(p => p.SessionOrder)
            .ToList();

        return performance.Workouts
            .SelectMany(workout => workout.Exercises
                .Where(e => e.Sets.Count > 0)
                .Select(e => (WorkoutKey: session.ResolveLoggedWorkoutKey(workout.WorkoutId), Exercise: e)))
            .GroupBy(x => (x.WorkoutKey, x.Exercise.ExerciseExternalId), x => x.Exercise)
            .SelectMany(blocks =>
            {
                var inSession = placements.Where(p => p.Exercise.ExerciseExternalId == blocks.Key.ExerciseExternalId).ToList();
                var inWorkout = inSession.Where(p => p.WorkoutId == blocks.Key.WorkoutKey).ToList();
                var blockCount = blocks.Count();

                if (inWorkout.Count == 0 && blockCount < inSession.Count)
                {
                    IReadOnlyList<SessionExercise> everyCopy = inSession.Select(p => p.Exercise).ToList();
                    return blocks.Select(block => (block, everyCopy));
                }

                // A save without workout ids puts the whole session into one logged workout.
                var isWholeSession = inWorkout.Count == 0
                                     || (performance.Workouts.Count == 1 && blockCount > inWorkout.Count);

                return blocks.Zip(
                    isWholeSession ? inSession : inWorkout,
                    (block, placement) => (block, (IReadOnlyList<SessionExercise>)[placement.Exercise]));
            });
    }

    /// <summary>
    /// Whether the log holds a completed set or a score.
    /// </summary>
    public static bool HasLoggedEvidence(this SessionExecution execution) =>
        execution.Performance is { } performance
        && (performance.WodResult is not null
            || performance.Workouts.Any(w => w.WodResult is not null
                || w.Exercises.Any(e => e.WodResult is not null || e.Sets.Any(s => s.CompletedAt is not null))));

    /// <summary>
    /// Whether the client ticked or logged anything; an opened but untouched record has not.
    /// </summary>
    public static bool HasRecordedWork(this SessionExecution execution) =>
        execution.CompletedExerciseInstanceIds.Count > 0
        || execution.CompletedWorkoutIds is { Count: > 0 }
        || execution.HasLoggedEvidence();

    /// <summary>
    /// The record that stands for a session: a complete one first, else the latest day with recorded work.
    /// </summary>
    public static SessionExecution? SelectSessionRecord(
        this IEnumerable<SessionExecution> executions, TrainingSession session) =>
        executions
            .Select(e => (Execution: e, IsComplete: e.IsSessionComplete(session)))
            .Where(x => x.IsComplete || x.Execution.HasRecordedWork())
            .OrderByDescending(x => x.IsComplete)
            .ThenByDescending(x => x.Execution.Date)
            .ThenByDescending(x => x.Execution.DateUpdated ?? x.Execution.DateCreated)
            .Select(x => x.Execution)
            .FirstOrDefault();

    /// <summary>
    /// The latest known activity on the record's own client-local day, or null when there is none.
    /// </summary>
    public static DateTime? ResolveLastActivityOnRecordDay(this SessionExecution execution, TimeZoneInfo timeZone)
    {
        var day = DateOnly.FromDateTime(execution.Date);
        bool IsOnRecordDay(DateTime? instant) =>
            instant is { } value && ClientLocalDateResolver.ResolveLocalDate(value, timeZone) == day;

        var latestSet = execution.Exercises
            .SelectMany(e => e.Sets)
            .Select(s => s.CompletedAt)
            .Where(IsOnRecordDay)
            .Max();

        return latestSet
               ?? new[] { execution.Performance?.StartedAt, execution.DateUpdated, execution.DateCreated }
                   .FirstOrDefault(IsOnRecordDay);
    }

    /// <summary>
    /// Local noon of the record's day in UTC: the stand-in instant when no real one falls on that day.
    /// </summary>
    public static DateTime ResolveRecordDayNoonUtc(this SessionExecution execution, TimeZoneInfo timeZone) =>
        TimeZoneInfo.ConvertTimeToUtc(
            DateOnly.FromDateTime(execution.Date).ToDateTime(new TimeOnly(12, 0)), timeZone);
}
