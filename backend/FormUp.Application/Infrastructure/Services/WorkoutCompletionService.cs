using FormUp.Application.Domain.Common;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Infrastructure.Services;

/// <summary>
/// Default implementation of <see cref="IWorkoutCompletionService"/>.
///
/// #841: previously fanned out a best-effort <c>TrainingCompletion</c> document after marking
/// the <c>WorkoutLog</c> complete (two collections, two writes, reconciled only best-effort).
/// Now both signals live on the SAME <see cref="SessionExecution"/> document — PR detection,
/// Performance completion, and the checkbox completion flags are set together and persisted in
/// ONE write. There is no fan-out step left to fail independently.
/// </summary>
public class WorkoutCompletionService(
    IMongoContext mongo,
    IPrDetectionService prDetection,
    INotificationService notifications,
    IClientLinkAuthorizationService linkAuthorizationService,
    ILogger<WorkoutCompletionService> logger) : IWorkoutCompletionService
{
    /// <inheritdoc />
    public async Task<List<string>> CompleteAsync(
        SessionExecution execution,
        DateTime completedAtUtc,
        TimeZoneInfo clientTimeZone,
        CancellationToken ct)
    {
        // 1. PR detection — mutates execution.Performance.Sections[].Exercises[].Sets[].IsPR in place.
        var prDescriptions = await prDetection.DetectAndMarkPRsAsync(execution, ct);

        // 2. Mark the execution as completed at the supplied instant.
        //    Date is set to midnight UTC on the CLIENT's local calendar day for completedAtUtc
        //    (#935) — whoever drives the completion (the client themselves, or a trainer via
        //    FinishSession), the resolved key is always the client's own time zone, using
        //    SessionExecution.ToCompletionDateUtc so a backdated finish is attributed correctly.
        //    The caller resolves clientTimeZone (never the trainer's) and passes it in.
        execution.Performance!.CompletedAt = completedAtUtc;
        execution.Status = SessionExecutionStatus.Completed;
        execution.Date = SessionExecution.ToCompletionDateUtc(completedAtUtc, clientTimeZone);
        execution.DateUpdated = DateTime.UtcNow;

        // 3. For plan-bound sessions, populate the checkbox completion flags too — every
        //    exercise/section in the session definition is now "complete", in the SAME write
        //    as the Performance data. This replaces the retired best-effort cross-collection
        //    TrainingCompletion fan-out (#841).
        if (execution.SessionId.HasValue && execution.PlanId.HasValue)
        {
            await PopulateCompletionFlagsAsync(execution, ct);
        }

        try
        {
            await mongo.SessionExecutions.ReplaceOneAsync(
                w => w.ExternalId == execution.ExternalId,
                execution,
                cancellationToken: ct);
        }
        catch (MongoWriteException ex)
            when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw new WorkoutAlreadyCompletedException(ex);
        }
        catch (MongoCommandException ex)
            when (ex.Code == 11000 /* E11000 */ || ex.CodeName == "DuplicateKey")
        {
            throw new WorkoutAlreadyCompletedException(ex);
        }

        // 4. Notify trainer when PRs were detected (throttled: max 1 per workout).
        await NotifyTrainerOfPersonalRecordsAsync(execution, prDescriptions, ct);

        return prDescriptions;
    }

    /// <inheritdoc />
    public async Task<bool> CompleteKeepingRecordedWorkAsync(
        SessionExecution execution, DateTime completedAtUtc, CancellationToken ct)
    {
        // The client's UpdateWorkout replaces the document without bumping Version, so DateUpdated guards too.
        var filter = Builders<SessionExecution>.Filter.Eq(e => e.ExternalId, execution.ExternalId)
                     & Builders<SessionExecution>.Filter.Eq(e => e.Status, SessionExecutionStatus.Partial)
                     & Builders<SessionExecution>.Filter.Eq(e => e.Version, execution.Version)
                     & Builders<SessionExecution>.Filter.Eq(e => e.DateUpdated, execution.DateUpdated);

        execution.Performance ??= new SessionExecutionPerformance { StartedAt = completedAtUtc };
        execution.Performance.CompletedAt = completedAtUtc;

        var prDescriptions = await prDetection.DetectAndMarkPRsAsync(execution, ct);

        execution.Status = SessionExecutionStatus.Completed;
        execution.DateUpdated = DateTime.UtcNow;
        execution.Version++;

        var result = await mongo.SessionExecutions.ReplaceOneAsync(filter, execution, cancellationToken: ct);

        if (result.MatchedCount == 0)
        {
            return false;
        }

        await NotifyTrainerOfPersonalRecordsAsync(execution, prDescriptions, ct);
        return true;
    }

    private async Task NotifyTrainerOfPersonalRecordsAsync(
        SessionExecution execution, List<string> prDescriptions, CancellationToken ct)
    {
        if (prDescriptions.Count == 0 || !execution.PlanId.HasValue)
        {
            return;
        }

        var planFilter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, execution.PlanId.Value);
        using var planCursor = await mongo.TrainingPlans.FindAsync(planFilter, cancellationToken: ct);
        var plan = await planCursor.FirstOrDefaultAsync(ct);

        if (plan is null)
        {
            return;
        }

        // Gate on the trainer's current link, not the plan's permanent author field —
        // authorship survives a collaboration ending, so without this check a revoked
        // trainer would keep receiving a persisted notification + device push for the
        // client's PRs (F6). Personal records are training-domain data.
        // plan.TrainerId / execution.ClientId are both ApplicationUser.Id (#840) — the
        // UserId-addressed overload; the trainer here is the plan's permanent author, not
        // the caller.
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientUserIdAsync(
            plan.TrainerId, execution.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            return;
        }

        await notifications.CreateAsync(
            plan.TrainerId,
            NotificationType.PersonalRecord,
            new Dictionary<string, string>
            {
                ["summary"] = string.Join(", ", prDescriptions.Take(3)),
                ["workoutLogId"] = execution.ExternalId.ToString(),
                ["clientId"] = execution.ClientId.ToString(),
            },
            ct: ct);
    }

    // ── Checkbox completion-flag population (single-write replacement for the retired
    //    best-effort TrainingCompletion fan-out) ─────────────────────────────────────
    private async Task PopulateCompletionFlagsAsync(SessionExecution execution, CancellationToken ct)
    {
        var planFilter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, execution.PlanId!.Value);
        using var planCursor = await mongo.TrainingPlans.FindAsync(planFilter, cancellationToken: ct);
        var plan = await planCursor.FirstOrDefaultAsync(ct);

        if (plan is null)
        {
            logger.LogWarning(
                "SessionExecution completion: plan {PlanId} not found for execution {ExternalId}.",
                execution.PlanId.Value, execution.ExternalId);
            return;
        }

        var session = plan.Weeks
            .SelectMany(w => w.Days)
            .SelectMany(d => d.Sessions)
            .FirstOrDefault(s => s.SessionId == execution.SessionId!.Value);

        if (session is null)
        {
            logger.LogWarning(
                "SessionExecution completion: session {SessionId} not found in plan {PlanId} for execution {ExternalId}.",
                execution.SessionId!.Value, execution.PlanId!.Value, execution.ExternalId);
            return;
        }

        // #857 phase 3b: complete every exercise INSTANCE (ExerciseId) directly — the flat
        // CompletedExerciseInstanceIds list already disambiguates duplicate catalog exercises
        // across workouts or standalone-vs-nested, so no per-workout attribution map is needed.
        var allInstanceIds = session.AllExercises.Select(e => e.ExerciseId).ToList();
        var allSectionIds = session.Workouts.Select(s => s.WorkoutId).ToList();

        execution.CompletedExerciseInstanceIds = allInstanceIds;
        execution.CompletedWorkoutIds = allSectionIds;
    }
}
