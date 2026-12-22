using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlans.DeleteTrainingPlan;

/// <summary>
/// Permanently deletes a training plan that has not started yet.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="db">Relational context, used to resolve the client's time zone.</param>
/// <param name="timeProvider">Clock.</param>
/// <param name="linkAuthorizationService">Resolves link capabilities — authorship identifies the
/// plan, the caller's live link to its client decides access.</param>
/// <param name="lockService">Reports the sessions the client is training right now.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.WhilePlanInProgress)]
public class DeleteTrainingPlanEndpoint(
    IMongoContext mongo,
    IApplicationDbContext db,
    TimeProvider timeProvider,
    IClientLinkAuthorizationService linkAuthorizationService,
    ISessionLockService lockService)
    : Endpoint<DeleteTrainingPlanRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/training/plans/{PlanId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Delete a training plan";
            s.Description = "Permanently deletes a plan. Refused once any published week has started (the client's " +
                            "local date is on or after the week's first day) or the client has started any session.";
            s.Response(StatusCodes.Status204NoContent, "Plan deleted");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "The caller's coach role was removed (COACH_ROLE_REMOVED)");
            s.Response(StatusCodes.Status404NotFound, "Plan not found, or not accessible to the caller");
            s.Response(StatusCodes.Status409Conflict,
                "PLAN_ALREADY_STARTED (a published week or a session has started) or PLAN_VERSION_CONFLICT (modified concurrently)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteTrainingPlanRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        // Verify authorship AND that the caller's link to the plan's client still grants
        // training access.
        var plan = await this.LoadOwnedTrainingPlanIfAllowedAsync(mongo, linkAuthorizationService, req.PlanId, trainerId, ct);

        if (plan is null)
        {
            return;
        }

        if (await HasStartedAsync(plan, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.PlanAlreadyStarted,
                "The plan has already started and cannot be deleted.", ct);
            return;
        }

        var filter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId)
                     & Builders<TrainingPlan>.Filter.Eq(p => p.TrainerId, trainerId)
                     & Builders<TrainingPlan>.Filter.Eq(p => p.Version, plan.Version);

        var result = await mongo.TrainingPlans.DeleteOneAsync(filter, ct);

        if (result.DeletedCount == 0)
        {
            await this.SendProblemAsync(409, ErrorCodes.PlanVersionConflict,
                "Version conflict. The plan was modified by another request.", ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }

    /// <summary>
    /// True when a published week's first day is on or before the client's local today, or the client
    /// started any session, whose results a delete would orphan.
    /// </summary>
    private async Task<bool> HasStartedAsync(TrainingPlan plan, CancellationToken ct)
    {
        var timeZone = await db.ResolveClientTimeZoneAsync(plan.ClientId, ct);
        var clientToday = ClientLocalDateResolver.ResolveLocalDate(timeProvider.GetUtcNow().UtcDateTime, timeZone);

        if (plan.StartDate.HasValue)
        {
            var planStart = DateOnly.FromDateTime(plan.StartDate.Value);

            if (plan.Weeks.Any(w => w.Status == WeekStatus.Published
                                    && planStart.AddDays((w.WeekNumber - 1) * 7) <= clientToday))
            {
                return true;
            }
        }

        var locks = await TrainingSessionLockLoader.LoadAsync(mongo, lockService, plan, clientToday, ct);

        return locks.Any(sessionLock => sessionLock.HasClientActivity);
    }
}
