using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Common;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlans.FinishSession;

/// <summary>
/// Lets a trainer close a session their client did only part of, keeping just the recorded work.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="completionService">Shared workout completion pipeline.</param>
/// <param name="linkAuthorizationService">Resolves the caller's live link to the plan's client.</param>
/// <param name="db">Resolves the client's time zone.</param>
/// <param name="lockService">Refuses a session the client is training right now.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.WhilePlanInProgress)]
public class FinishSessionEndpoint(
    IMongoContext mongo,
    IWorkoutCompletionService completionService,
    IClientLinkAuthorizationService linkAuthorizationService,
    IApplicationDbContext db,
    ISessionLockService lockService) : Endpoint<FinishSessionRequest, FinishSessionResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/trainer/training/plans/{PlanId}/sessions/{SessionId}/finish");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Finish a session on behalf of a client";
            s.Description =
                "Completes a partly done session on the day the client trained it, keeping only the ticks, " +
                "sets and scores they recorded. No sets are added from the plan.";
            s.Response<FinishSessionResponse>(StatusCodes.Status200OK, "Session finished");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "The caller may not finish sessions");
            s.Response(StatusCodes.Status404NotFound, "Plan or session not found, or not editable by the caller");
            s.Response(StatusCodes.Status409Conflict,
                "Already completed (SESSION_ALREADY_COMPLETED), nothing recorded (SESSION_NOT_STARTED), " +
                "client training now (session_locked) or record changed meanwhile " +
                "(TRAINING_COMPLETION_VERSION_CONFLICT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(FinishSessionRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        // "Not mine" and "no longer linked" both read as not found, to avoid an existence leak.
        var plan = await this.LoadOwnedTrainingPlanIfAllowedAsync(
            mongo, linkAuthorizationService, req.PlanId, Guid.Parse(userId), ct);

        if (plan is null)
        {
            return;
        }

        var session = plan.Weeks
            .SelectMany(w => w.Days)
            .SelectMany(d => d.Sessions)
            .FirstOrDefault(s => s.SessionId == req.SessionId);

        if (session is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var record = await LoadFinishableRecordOrRespondAsync(plan.ClientId, session, ct);

        if (record is null)
        {
            return;
        }

        // The client's zone, not the trainer's (#935): the record's day is the client's local day.
        var clientTimeZone = await db.ResolveClientTimeZoneAsync(plan.ClientId, ct);
        var completedAt = record.ResolveLastActivityOnRecordDay(clientTimeZone)
                          ?? record.ResolveRecordDayNoonUtc(clientTimeZone);

        if (!await completionService.CompleteKeepingRecordedWorkAsync(record, completedAt, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.TrainingCompletionVersionConflict,
                "The client changed this session meanwhile. Reload and try again.", ct);
            return;
        }

        await Send.OkAsync(new FinishSessionResponse
        {
            WorkoutLogId = record.ExternalId,
            PlanId = req.PlanId,
            SessionId = req.SessionId,
            CompletedAt = completedAt
        }, ct);
    }

    private async Task<SessionExecution?> LoadFinishableRecordOrRespondAsync(
        Guid clientUserId, TrainingSession session, CancellationToken ct)
    {
        var filter = Builders<SessionExecution>.Filter.Eq(e => e.ClientId, clientUserId)
                     & Builders<SessionExecution>.Filter.Eq(e => e.SessionId, session.SessionId);
        using var cursor = await mongo.SessionExecutions.FindAsync(filter, cancellationToken: ct);
        var record = (await cursor.ToListAsync(ct)).SelectSessionRecord(session);

        if (record is not null && record.IsSessionComplete(session))
        {
            await this.SendProblemAsync(409, ErrorCodes.SessionAlreadyCompleted,
                "This session is already completed.", ct);
            return null;
        }

        if (record is null)
        {
            await this.SendProblemAsync(409, ErrorCodes.SessionNotStarted,
                "The client has not done anything in this session.", ct);
            return null;
        }

        var locks = await lockService.GetStateAsync([session.SessionId], ct);

        if (locks.Any(l => l.Type == LockType.Live && l.Holder == LockHolder.Client))
        {
            await this.SendProblemAsync(409, ErrorCodes.SessionLocked,
                "The client is training this session right now.", ct);
            return null;
        }

        return record;
    }
}
