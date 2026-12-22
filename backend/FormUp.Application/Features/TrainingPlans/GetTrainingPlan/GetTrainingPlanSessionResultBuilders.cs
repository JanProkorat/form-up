using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;

namespace FormUp.Application.Features.TrainingPlans.GetTrainingPlan;

/// <summary>
/// Fills in what the client did in each session, from the same record the coach finish would act on.
/// </summary>
internal static class GetTrainingPlanSessionResultBuilders
{
    /// <summary>
    /// Sets the result fields of each session with recorded work, adding its entry when it has none yet.
    /// </summary>
    internal static void FoldInSessionResults(
        GetTrainingPlanResponse response,
        List<SessionExecution> executions,
        Dictionary<Guid, TrainingSession> sessionLookup,
        TimeZoneInfo clientTimeZone)
    {
        var entries = response.SessionExecutions.ToDictionary(e => e.SessionId);

        foreach (var group in executions.Where(e => e.SessionId.HasValue).GroupBy(e => e.SessionId!.Value))
        {
            if (!sessionLookup.TryGetValue(group.Key, out var session))
            {
                continue;
            }

            var record = group.SelectSessionRecord(session);

            if (record is null || !record.HasRecordedWork())
            {
                continue;
            }

            if (!entries.TryGetValue(group.Key, out var entry))
            {
                entry = new SessionExecutionDto { SessionId = group.Key };
                response.SessionExecutions.Add(entry);
            }

            Fill(entry, record, session, clientTimeZone);
        }
    }

    private static void Fill(
        SessionExecutionDto entry, SessionExecution record, TrainingSession session, TimeZoneInfo clientTimeZone)
    {
        var performance = record.Performance;
        var completedAt = performance?.CompletedAt ?? record.ResolveLastActivityOnRecordDay(clientTimeZone);

        // The noon stand-in the coach finish may have stored is not a time the client trained at.
        if (completedAt == record.ResolveRecordDayNoonUtc(clientTimeZone))
        {
            completedAt = null;
        }

        var minutes = completedAt is { } end && performance is not null
            ? (int)(end - performance.StartedAt).TotalMinutes
            : 0;
        var doneIds = ResolveDoneInstanceIds(record, session);

        entry.Status = record.IsSessionComplete(session) ? SessionResultStatus.Done : SessionResultStatus.PartlyDone;
        entry.CompletedDate = DateOnly.FromDateTime(record.Date);
        entry.DoneExerciseInstanceIds = doneIds;
        entry.DoneExerciseCount = doneIds.Count;
        entry.TotalExerciseCount = session.AllExercises.Count;
        entry.WorkoutResults = BuildWorkoutResults(performance, session);
        entry.Mood = performance?.Mood;
        entry.Notes = performance?.Notes;
        entry.DurationMinutes = minutes > 0 ? minutes : null;
        entry.CompletedAt = completedAt;
    }

    private static List<Guid> ResolveDoneInstanceIds(SessionExecution record, TrainingSession session)
    {
        var allIds = session.AllExercises.Select(e => e.ExerciseId).ToList();

        // The client's own finish ticks every exercise, skipped ones included, so then only the log counts.
        var isBulkTicked = record.Status == SessionExecutionStatus.Completed
                           && allIds.All(record.CompletedExerciseInstanceIds.Contains)
                           && record.HasLoggedEvidence();

        var done = isBulkTicked
            ? new SessionExecution { Performance = record.Performance }.ResolveCompletedInstanceIds(session)
            : record.ResolveCompletedInstanceIds(session);

        var scoredWorkoutIds = BuildWorkoutResults(record.Performance, session).Select(r => r.WorkoutId).ToHashSet();
        done.UnionWith(session.Workouts
            .Where(w => scoredWorkoutIds.Contains(w.WorkoutId))
            .SelectMany(w => w.Exercises)
            .Select(e => e.ExerciseId));

        // A score on a standalone exercise marks that exercise done.
        done.UnionWith((record.Performance?.Workouts ?? [])
            .SelectMany(w => w.Exercises)
            .Where(e => e.WodResult is not null)
            .SelectMany(e => session.StandaloneExercises.Where(s => s.ExerciseExternalId == e.ExerciseExternalId))
            .Select(e => e.ExerciseId));

        return allIds.Where(done.Contains).ToList();
    }

    private static List<SessionWorkoutResultDto> BuildWorkoutResults(
        SessionExecutionPerformance? performance, TrainingSession session)
    {
        if (performance is null)
        {
            return [];
        }

        var results = new List<SessionWorkoutResultDto>();

        foreach (var logged in performance.Workouts)
        {
            var loggedKey = session.ResolveLoggedWorkoutKey(logged.WorkoutId);

            if (logged.WodResult is not null)
            {
                Add(loggedKey ?? FindWorkoutId(session, logged.Exercises.FirstOrDefault()), logged.WodResult);
            }

            foreach (var exercise in logged.Exercises.Where(e => e.WodResult is not null))
            {
                Add(loggedKey ?? FindWorkoutId(session, exercise), exercise.WodResult!);
            }
        }

        // The app keeps the score of a workout without exercises on the session itself.
        if (performance.WodResult is not null)
        {
            var emptyWorkouts = session.Workouts.Where(w => w.Exercises.Count == 0).ToList();
            Add(emptyWorkouts.Count == 1 ? emptyWorkouts[0].WorkoutId : null, performance.WodResult);
        }

        return results;

        void Add(Guid? workoutId, WodResult wodResult)
        {
            if (workoutId is null || results.All(r => r.WorkoutId != workoutId))
            {
                results.Add(new SessionWorkoutResultDto { WorkoutId = workoutId, WodResult = wodResult });
            }
        }
    }

    /// <summary>The one plan workout holding the logged exercise, or null when none or several do.</summary>
    private static Guid? FindWorkoutId(TrainingSession session, WorkoutExercise? logged)
    {
        var matches = session.Workouts
            .Where(w => w.Exercises.Any(e => e.ExerciseExternalId == logged?.ExerciseExternalId))
            .Take(2)
            .ToList();

        return matches.Count == 1 ? matches[0].WorkoutId : null;
    }
}
