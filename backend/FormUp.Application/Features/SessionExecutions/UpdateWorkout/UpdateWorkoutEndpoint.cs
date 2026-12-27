using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.SessionExecutions.Shared;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.EntityFrameworkCore;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionExecutions.UpdateWorkout;

/// <summary>
/// Progressively updates a session execution's Performance data with exercise/set data.
/// Designed for offline-first: replaces all exercise data with current state.
/// As a best-effort side-effect, detects newly-completed sets that beat the
/// client's historical best weight (tie-broken by reps) and writes a
/// <see cref="PersonalRecord"/> document for each one, then marks the
/// corresponding <see cref="WorkoutSet.IsPR"/> flag on the execution.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="db">PostgreSQL context (used for trainer-link lookup).</param>
/// <param name="notifier">SignalR notifier for broadcasting PR events.</param>
/// <param name="logger">Logger for best-effort PR warning messages.</param>
public class UpdateWorkoutEndpoint(
    IMongoContext mongo,
    IApplicationDbContext db,
    IRealtimeNotifier notifier,
    ILogger<UpdateWorkoutEndpoint> logger) : Endpoint<UpdateWorkoutRequest, WorkoutLogDetail>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/client/training/logs/{LogId}");
        Roles(AppRoles.Client);
        Summary(s =>
        {
            s.Summary = "Update workout log";
            s.Description = "Progressively updates a workout with exercise and set data. Replaces all exercise data.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateWorkoutRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var clientId = Guid.Parse(userId);

        var filter = Builders<SessionExecution>.Filter.Eq(w => w.ExternalId, req.LogId)
                     & Builders<SessionExecution>.Filter.Eq(w => w.ClientId, clientId)
                     & Builders<SessionExecution>.Filter.Exists(w => w.Performance)
                     & Builders<SessionExecution>.Filter.Eq(w => w.Status, SessionExecutionStatus.Partial);

        using var cursor = await mongo.SessionExecutions.FindAsync(filter, cancellationToken: ct);
        var log = await cursor.FirstOrDefaultAsync(ct);

        if (log is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var performance = log.Performance!;

        // ── Determine whether all request exercises carry WorkoutId ───────────────
        // Legacy clients (no WorkoutId) → single-workout fallback for backward compat.
        var allHaveWorkoutId = req.Exercises.Count > 0
                               && req.Exercises.All(e => e.WorkoutId.HasValue);

        // Snapshot of the stored sets, taken before they are replaced. Used to freeze Planned* fields
        // and to tell which sets are newly completed by this call.
        // A set number sent twice inside one exercise entry keeps the first, so it cannot block later saves.
        var storedSets = KeySets(performance.Workouts, allHaveWorkoutId)
            .DistinctBy(x => x.Key)
            .ToDictionary(x => x.Key, x => x.Set);
        var previouslyCompleted = storedSets
            .Where(x => x.Value.CompletedAt.HasValue)
            .Select(x => x.Key)
            .ToHashSet();

        performance.Mood = req.Mood;
        performance.Notes = req.Notes?.Trim();
        performance.WodResult = req.WodResult;

        if (allHaveWorkoutId)
        {
            // ── Workout-aware path: exercises are routed to their designated workout ──
            // Each exercise in the request carries the WorkoutId it belongs to.
            // We update or create workouts as needed, preserving workouts that the
            // request does not mention (empty workouts remain in the document).
            //
            // Group request exercises by WorkoutId.
            var exercisesByWorkoutId = req.Exercises
                .GroupBy(e => e.WorkoutId!.Value)
                .ToDictionary(g => g.Key, g => g.ToList());

            // Walk existing workouts and update their exercise lists.
            // Workouts in the stored log that are not in the request remain untouched.
            foreach (var workout in performance.Workouts)
            {
                if (!exercisesByWorkoutId.TryGetValue(workout.WorkoutId, out var workoutExercises))
                    continue;

                workout.Exercises = workoutExercises.Select(re => new WorkoutExercise
                {
                    ExerciseExternalId = re.ExerciseExternalId,
                    ExerciseName = re.ExerciseName,
                    WodResult = re.WodResult,
                    Sets = re.Sets.Select(ToWorkoutSet).ToList()
                }).ToList();
            }

            // Handle exercises for workouts that don't exist yet in the stored log
            // (can happen on first write if the document was just created with no workouts).
            var existingWorkoutIds = performance.Workouts.Select(w => w.WorkoutId).ToHashSet();
            foreach (var (workoutId, workoutExercises) in exercisesByWorkoutId)
            {
                if (existingWorkoutIds.Contains(workoutId))
                    continue;

                // New workout for this log — add it at the end.
                performance.Workouts.Add(new LoggedWorkout
                {
                    WorkoutId = workoutId,
                    Order = performance.Workouts.Count,
                    Name = "Hlavní",
                    Exercises = workoutExercises.Select(re => new WorkoutExercise
                    {
                        ExerciseExternalId = re.ExerciseExternalId,
                        ExerciseName = re.ExerciseName,
                        WodResult = re.WodResult,
                        Sets = re.Sets.Select(ToWorkoutSet).ToList()
                    }).ToList()
                });
            }
        }
        else
        {
            // ── Legacy / single-workout path (no WorkoutId in request) ─────────────
            // All exercises are placed into a single default workout.
            // This preserves backward compatibility with clients that do not send WorkoutId.
            // For multi-workout logs that already exist, all request exercises collapse
            // into the first workout — this is the existing behaviour for legacy clients.
            var fallbackWorkoutId = performance.Workouts.Count > 0
                ? performance.Workouts[0].WorkoutId
                : Guid.NewGuid();

            var exercises = req.Exercises.Select(re => new WorkoutExercise
            {
                ExerciseExternalId = re.ExerciseExternalId,
                ExerciseName = re.ExerciseName,
                WodResult = re.WodResult,
                Sets = re.Sets.Select(ToWorkoutSet).ToList()
            }).ToList();

            if (performance.Workouts.Count == 1)
            {
                performance.Workouts[0].Exercises = exercises;
            }
            else
            {
                performance.Workouts =
                [
                    new LoggedWorkout
                    {
                        WorkoutId = fallbackWorkoutId,
                        Order = 0,
                        Name = "Hlavní",
                        Exercises = exercises
                    }
                ];
            }
        }

        // A Planned* value already stored is immutable: later requests cannot overwrite it.
        foreach (var (key, _, set) in KeySets(performance.Workouts, allHaveWorkoutId))
        {
            if (!storedSets.TryGetValue(key, out var stored))
            {
                continue;
            }

            set.PlannedReps = stored.PlannedReps ?? set.PlannedReps;
            set.PlannedWeightKg = stored.PlannedWeightKg ?? set.PlannedWeightKg;
            set.PlannedRpe = stored.PlannedRpe ?? set.PlannedRpe;
            set.PlannedDurationSeconds = stored.PlannedDurationSeconds ?? set.PlannedDurationSeconds;
            set.PlannedDistanceMeters = stored.PlannedDistanceMeters ?? set.PlannedDistanceMeters;
        }

        log.DateUpdated = DateTime.UtcNow;

        // A coach may finish the session after the read; a finished record must not be replaced.
        var stillPartial = Builders<SessionExecution>.Filter.Eq(w => w.ExternalId, req.LogId)
                           & Builders<SessionExecution>.Filter.Eq(w => w.Status, SessionExecutionStatus.Partial);

        var saved = await mongo.SessionExecutions.ReplaceOneAsync(stillPartial, log, cancellationToken: ct);

        if (saved.MatchedCount == 0)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        // ── Best-effort PR detection side-effect ──────────────────────────────────
        // The log update is already committed above. A failure here must NOT fail
        // the response — the client contract is the log update, not PR bookkeeping.
        try
        {
            var prFlagsChanged = await DetectAndPersistPRsAsync(
                log, clientId, previouslyCompleted, allHaveWorkoutId, notifier, ct);

            // If any IsPR flags were set on the in-memory log object, persist them
            // back with a second replace so the response and DB stay consistent.
            if (prFlagsChanged)
            {
                log.DateUpdated = DateTime.UtcNow;
                await mongo.SessionExecutions.ReplaceOneAsync(stillPartial, log, cancellationToken: ct);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex,
                "PR detection side-effect failed for session execution {LogId}. Log update succeeded.",
                req.LogId);
        }

        await Send.OkAsync(WorkoutLogDetail.FromDocument(log), ct);
    }

    /// <summary>
    /// Identifies a logged set. <c>Occurrence</c> tells apart repeated entries of one exercise.
    /// </summary>
    private readonly record struct SetKey(Guid? WorkoutId, Guid ExerciseExternalId, int Occurrence, int SetNumber);

    /// <summary>
    /// Lists every set with its key. Without <paramref name="perWorkout"/> repeats are counted across the
    /// whole log, because a request without workout ids collapses all workouts into one.
    /// Entries without sets (timed results) are not counted, so adding one does not shift later blocks.
    /// </summary>
    private static IEnumerable<(SetKey Key, string ExerciseName, WorkoutSet Set)> KeySets(
        IEnumerable<LoggedWorkout> workouts, bool perWorkout) =>
        workouts
            .SelectMany(workout => workout.Exercises
                .Where(e => e.Sets.Count > 0)
                .Select(e => (WorkoutId: perWorkout ? workout.WorkoutId : (Guid?)null, Exercise: e)))
            .GroupBy(x => (x.WorkoutId, x.Exercise.ExerciseExternalId))
            .SelectMany(repeats => repeats.SelectMany((x, occurrence) => x.Exercise.Sets.Select(s =>
                (new SetKey(x.WorkoutId, x.Exercise.ExerciseExternalId, occurrence, s.SetNumber),
                    x.Exercise.ExerciseName, s))));

    /// <summary>
    /// Maps a requested set onto a new stored set.
    /// </summary>
    private static WorkoutSet ToWorkoutSet(UpdateWorkoutSetRequest set) => new()
    {
        SetNumber = set.SetNumber,
        Reps = set.Reps,
        WeightKg = set.WeightKg,
        Rpe = set.Rpe,
        DurationSeconds = set.DurationSeconds,
        DistanceMeters = set.DistanceMeters,
        CompletedAt = set.CompletedAt,
        PlannedReps = set.PlannedReps,
        PlannedWeightKg = set.PlannedWeightKg,
        PlannedRpe = set.PlannedRpe,
        PlannedDurationSeconds = set.PlannedDurationSeconds,
        PlannedDistanceMeters = set.PlannedDistanceMeters
    };

    // ── PR detection — inline helper, lives entirely within this slice ────────────
    // Returns true when at least one WorkoutSet.IsPR flag was flipped to true
    // (so the caller knows to persist the updated log).

    private async Task<bool> DetectAndPersistPRsAsync(
        SessionExecution log,
        Guid clientId,
        HashSet<SetKey> previouslyCompleted,
        bool perWorkout,
        IRealtimeNotifier realtimeNotifier,
        CancellationToken ct)
    {
        // Collect newly-completed sets (CompletedAt moved null → non-null),
        // only for sets with both weight and reps recorded (required for comparison).
        var newlyCompletedByExercise = KeySets(log.Performance!.Workouts, perWorkout)
            .Where(x =>
                x.Set.CompletedAt.HasValue &&
                x.Set.WeightKg.HasValue &&
                x.Set.Reps.HasValue &&
                !previouslyCompleted.Contains(x.Key))
            .GroupBy(x => x.Key.ExerciseExternalId)
            .ToList();

        if (newlyCompletedByExercise.Count == 0)
            return false;

        // ── Historical logs for prior-max lookups — fetched ONCE per request ───────
        // Exercises now live inside workouts, so ElemMatch on a flat exercises field is not
        // available. Filter by clientId + completed + carries Performance + not-this-log;
        // exercise lookup is done in-memory per exercise group below. This query does not vary
        // by exercise, so it is hoisted above the per-exercise loop (see #661).
        var priorLogFilter = Builders<SessionExecution>.Filter.And(
            Builders<SessionExecution>.Filter.Eq(w => w.ClientId, clientId),
            Builders<SessionExecution>.Filter.Eq(w => w.Status, SessionExecutionStatus.Completed),
            Builders<SessionExecution>.Filter.Exists(w => w.Performance),
            Builders<SessionExecution>.Filter.Ne(w => w.ExternalId, log.ExternalId));

        using var priorCursor = await mongo.SessionExecutions.FindAsync(
            priorLogFilter,
            cancellationToken: ct);
        var priorLogs = await priorCursor.ToListAsync(ct);

        var anyPrFlagged = false;

        foreach (var exerciseGroup in newlyCompletedByExercise)
        {
            var exerciseExternalId = exerciseGroup.Key;
            var exerciseName = exerciseGroup.First().ExerciseName;

            // ── 1. Historical max from prior COMPLETED session executions ─────────
            decimal runningBestWeight = 0m;
            int runningBestReps = 0;

            foreach (var priorLog in priorLogs)
            {
                // One session can hold several blocks of the exercise.
                var priorSets = priorLog.Exercises
                    .Where(e => e.ExerciseExternalId == exerciseExternalId)
                    .SelectMany(e => e.Sets);

                foreach (var s in priorSets.Where(
                    s => s.CompletedAt.HasValue && s.WeightKg.HasValue && s.Reps.HasValue))
                {
                    if (s.WeightKg!.Value > runningBestWeight ||
                        (s.WeightKg.Value == runningBestWeight && s.Reps!.Value > runningBestReps))
                    {
                        runningBestWeight = s.WeightKg.Value;
                        runningBestReps = s.Reps!.Value;
                    }
                }
            }

            // ── 2. Historical max from PersonalRecord collection ──────────────────
            var existingPrFilter = Builders<PersonalRecord>.Filter.And(
                Builders<PersonalRecord>.Filter.Eq(r => r.ClientId, clientId),
                Builders<PersonalRecord>.Filter.Eq(r => r.ExerciseExternalId, exerciseExternalId));

            var existingPrSort = Builders<PersonalRecord>.Sort
                .Descending(r => r.WeightKg)
                .Descending(r => r.Reps);

            using var prCursor = await mongo.PersonalRecords.FindAsync(
                existingPrFilter,
                new FindOptions<PersonalRecord> { Sort = existingPrSort, Limit = 1 },
                ct);
            var bestExistingPr = await prCursor.FirstOrDefaultAsync(ct);

            if (bestExistingPr is not null)
            {
                if (bestExistingPr.WeightKg > runningBestWeight ||
                    (bestExistingPr.WeightKg == runningBestWeight &&
                     bestExistingPr.Reps > runningBestReps))
                {
                    runningBestWeight = bestExistingPr.WeightKg;
                    runningBestReps = bestExistingPr.Reps;
                }
            }

            // ── 3. Evaluate each newly-completed set with a running max ───────────
            // Ordering by SetNumber ensures lower sets are evaluated before higher ones.
            // Using a running max means a single call can emit multiple PRs for strictly
            // ascending sets, but a lower set after a higher one does not re-win.
            foreach (var item in exerciseGroup.OrderBy(x => x.Set.SetNumber))
            {
                var newSet = item.Set;
                var setWeight = newSet.WeightKg!.Value;
                var setReps = newSet.Reps!.Value;

                var isPR = setWeight > runningBestWeight ||
                           (setWeight == runningBestWeight && setReps > runningBestReps);

                if (!isPR)
                    continue;

                // In-app idempotency check: if a PR row already exists for this set of this log, the set was
                // already processed — skip the insert but still honour the running max.
                // The unique Mongo index on the same fields provides the final atomicity
                // guarantee in case of a race between concurrent requests.
                var idempotencyFilter = Builders<PersonalRecord>.Filter.And(
                    Builders<PersonalRecord>.Filter.Eq(r => r.WorkoutLogId, log.ExternalId),
                    Builders<PersonalRecord>.Filter.Eq(r => r.WorkoutId, item.Key.WorkoutId),
                    Builders<PersonalRecord>.Filter.Eq(r => r.ExerciseExternalId, exerciseExternalId),
                    Builders<PersonalRecord>.Filter.Eq(r => r.Occurrence, item.Key.Occurrence),
                    Builders<PersonalRecord>.Filter.Eq(r => r.SetNumber, newSet.SetNumber));

                using var dupCursor = await mongo.PersonalRecords.FindAsync(
                    idempotencyFilter,
                    new FindOptions<PersonalRecord> { Limit = 1 },
                    ct);
                var existingRecord = await dupCursor.FirstOrDefaultAsync(ct);

                if (existingRecord is not null)
                {
                    // Already recorded — mark in-memory and advance the running max.
                    newSet.IsPR = true;
                    anyPrFlagged = true;
                    runningBestWeight = setWeight;
                    runningBestReps = setReps;
                    continue;
                }

                // Insert the PersonalRecord document.
                var pr = new PersonalRecord
                {
                    ExternalId = Guid.NewGuid(),
                    ClientId = clientId,
                    ExerciseExternalId = exerciseExternalId,
                    ExerciseName = exerciseName,
                    WeightKg = setWeight,
                    Reps = setReps,
                    AchievedAt = newSet.CompletedAt!.Value,
                    WorkoutLogId = log.ExternalId,
                    WorkoutId = item.Key.WorkoutId,
                    Occurrence = item.Key.Occurrence,
                    SetNumber = newSet.SetNumber,
                    Version = 1,
                    DateCreated = DateTime.UtcNow
                };

                await mongo.PersonalRecords.InsertOneAsync(pr, cancellationToken: ct);

                // Mark the in-memory set so it's included in the second log replace.
                newSet.IsPR = true;
                anyPrFlagged = true;
                runningBestWeight = setWeight;
                runningBestReps = setReps;

                // ── Broadcast personalrecordachieved to client + active trainers ───────
                // Best-effort: failure must NOT surface as a request error.
                // The insert already committed above — we broadcast exactly once
                // per newly-inserted PR. Idempotency-skipped PRs do NOT reach here.
                await BroadcastPrAchievedAsync(pr, realtimeNotifier, ct);
            }
        }

        return anyPrFlagged;
    }

    private async Task BroadcastPrAchievedAsync(
        PersonalRecord pr,
        IRealtimeNotifier realtimeNotifier,
        CancellationToken ct)
    {
        var payload = new
        {
            ClientId = pr.ClientId,
            ExerciseExternalId = pr.ExerciseExternalId,
            ExerciseName = pr.ExerciseName,
            WeightKg = pr.WeightKg,
            Reps = pr.Reps,
            AchievedAt = pr.AchievedAt
        };

        try
        {
            // Notify the client themselves.
            await realtimeNotifier.NotifyAsync(pr.ClientId, "personalrecordachieved", payload, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex,
                "Failed to broadcast personalrecordachieved to client {ClientId}.", pr.ClientId);
        }

        // Notify each active trainer linked to this client. Personal records are training-domain
        // data — the recipient query must carry the same CanViewTrainingPlans requirement the
        // REST route serving this collection (GetClientTimeline) enforces (F6), otherwise a
        // nutrition-only professional receives exercise/weight/rep data over SignalR that the
        // gated REST route would refuse them.
        List<Guid> trainerUserIds;
        try
        {
            trainerUserIds = await db.ClientProfessionalLinks
                .AsNoTracking()
                .Where(l => l.ClientProfile.UserId == pr.ClientId && l.ConnectionState != ConnectionState.Ended && l.CanViewTrainingPlans)
                .Select(l => l.ProfessionalProfile.UserId)
                .ToListAsync(ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex,
                "Failed to look up active trainers for client {ClientId} during PR broadcast.", pr.ClientId);
            return;
        }

        foreach (var trainerId in trainerUserIds)
        {
            try
            {
                await realtimeNotifier.NotifyAsync(trainerId, "personalrecordachieved", payload, ct);
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex,
                    "Failed to broadcast personalrecordachieved to trainer {TrainerId}.", trainerId);
            }
        }
    }
}
