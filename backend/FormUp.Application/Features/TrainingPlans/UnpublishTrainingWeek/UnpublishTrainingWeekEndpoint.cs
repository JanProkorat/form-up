using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlans.GetTrainingPlan;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlans.UnpublishTrainingWeek;

/// <summary>
/// Hides a not-yet-started week of a training plan from the client again. Unpublishing the last
/// published week returns the plan to Draft.
/// </summary>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.WhilePlanInProgress)]
public class UnpublishTrainingWeekEndpoint(
    IMongoContext mongo,
    IApplicationDbContext db,
    ISessionLockService lockService,
    IRealtimeNotifier notifier,
    PlanConcurrencyGuard guard,
    IClientLinkAuthorizationService linkAuthorizationService,
    TimeProvider timeProvider) : Endpoint<UnpublishTrainingWeekRequest, GetTrainingPlanResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/plans/{PlanId}/weeks/{WeekNumber}/unpublish");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Unpublish a week of a training plan";
            s.Description = "Sets the week back to Draft. Allowed only before the week's Monday (the client's local date) " +
                            "and while the client has not started any session in the week.";
            s.Response<GetTrainingPlanResponse>(StatusCodes.Status200OK, "The plan with the week unpublished");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest,
                "The week is missing or not published, or the plan is not Active (PLAN_NOT_ACTIVE)");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "The caller's coach role was removed (COACH_ROLE_REMOVED)");
            s.Response(StatusCodes.Status404NotFound, "Plan not found, or not editable by the caller");
            s.Response(StatusCodes.Status409Conflict,
                "The week has already started (WEEK_ALREADY_STARTED), the client started a session in it " +
                "(WEEK_HAS_STARTED_SESSIONS), or the plan was changed concurrently (PLAN_VERSION_CONFLICT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UnpublishTrainingWeekRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var lookupFilter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId)
                           & Builders<TrainingPlan>.Filter.Eq(p => p.TrainerId, trainerId);

        // The guard takes the write filter and update by value, so whether this is the last published
        // week is read up front; the write filter below re-checks it atomically.
        var preReadPlan = await mongo.TrainingPlans.Find(lookupFilter).FirstOrDefaultAsync(ct);
        if (preReadPlan is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var isLastPublishedWeek = !preReadPlan.Weeks.Any(
            w => w.WeekNumber != req.WeekNumber && w.Status == WeekStatus.Published);

        // Gate on an Active plan and the target week still Published, so a concurrent change matches nothing.
        var writeFilter = lookupFilter
            & Builders<TrainingPlan>.Filter.Eq(p => p.Status, TrainingPlanStatus.Active)
            & Builders<TrainingPlan>.Filter.ElemMatch(p => p.Weeks,
                w => w.WeekNumber == req.WeekNumber && w.Status == WeekStatus.Published);

        var update = Builders<TrainingPlan>.Update
            .Set("weeks.$[w].status", WeekStatus.Draft.ToString())
            .Unset("weeks.$[w].datePublished")
            .Set(p => p.DateUpdated, timeProvider.GetUtcNow().UtcDateTime)
            .Inc(p => p.Version, 1);

        var otherPublishedWeek = Builders<TrainingPlan>.Filter.ElemMatch(p => p.Weeks,
            w => w.WeekNumber != req.WeekNumber && w.Status == WeekStatus.Published);

        if (isLastPublishedWeek)
        {
            // A concurrent publish of another week then yields PLAN_VERSION_CONFLICT.
            writeFilter &= Builders<TrainingPlan>.Filter.Not(otherPublishedWeek);
            update = update.Set(p => p.Status, TrainingPlanStatus.Draft);
        }
        else
        {
            // Two concurrent unpublishes of the last two published weeks cannot both match.
            writeFilter &= otherPublishedWeek;
        }

        var arrayFilters = new List<ArrayFilterDefinition>
        {
            new BsonDocumentArrayFilterDefinition<BsonDocument>(new BsonDocument
            {
                { "w.weekNumber", req.WeekNumber },
                { "w.status", WeekStatus.Published.ToString() }
            })
        };

        var guardResult = await guard.UpdateWithArrayFilterGuardAsync(
            mongo.TrainingPlans,
            lookupFilter,
            (plan, authorizeCt) => AuthorizeAsync(plan, trainerId, authorizeCt),
            (plan, validateCt) => ValidateAsync(plan, req.WeekNumber, validateCt),
            writeFilter,
            update,
            arrayFilters,
            ct);

        switch (guardResult.Outcome)
        {
            case PlanConcurrencyOutcome.NotFound:
                await Send.NotFoundAsync(ct);
                return;
            case PlanConcurrencyOutcome.ReplaceConflict:
                await this.SendProblemAsync(409, ErrorCodes.PlanVersionConflict,
                    "Version conflict. The week was modified concurrently.", ct);
                return;
            case PlanConcurrencyOutcome.HandledByMutator:
                return;
        }

        var updatedPlan = guardResult.Document!;

        await notifier.NotifyAsync(updatedPlan.ClientId, "trainingplanupdated", new
        {
            PlanId = updatedPlan.ExternalId,
            req.WeekNumber,
        }, ct);

        var clientPublicId = await db.ResolveClientPublicIdAsync(updatedPlan.ClientId, ct);
        var bodyParts = await ExerciseBodyPartsLoader.LoadAsync(mongo, updatedPlan.Weeks.SelectMany(w => w.Days), ct);
        await Send.OkAsync(GetTrainingPlanResponse.FromDocument(updatedPlan, clientPublicId, bodyParts), ct);
    }

    private async Task<bool> AuthorizeAsync(TrainingPlan plan, Guid trainerId, CancellationToken ct)
    {
        // plan.ClientId is ApplicationUser.Id (#840).
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientUserIdAsync(
            trainerId, plan.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            await Send.NotFoundAsync(ct);
            return false;
        }

        return true;
    }

    private async Task<bool> ValidateAsync(TrainingPlan plan, int weekNumber, CancellationToken ct)
    {
        var week = plan.Weeks.FirstOrDefault(w => w.WeekNumber == weekNumber);
        if (week is null)
        {
            ThrowError($"Week {weekNumber} not found in plan.");
            return false;
        }

        if (week.Status != WeekStatus.Published)
        {
            ThrowError($"Week {weekNumber} is not published.");
            return false;
        }

        if (plan.Status != TrainingPlanStatus.Active)
        {
            this.ThrowErrorWithCode(ErrorCodes.PlanNotActive, "Only weeks of an active plan can be unpublished.");
            return false;
        }

        var timeZone = await db.ResolveClientTimeZoneAsync(plan.ClientId, ct);
        var clientToday = ClientLocalDateResolver.ResolveLocalDate(timeProvider.GetUtcNow().UtcDateTime, timeZone);

        if (plan.StartDate.HasValue
            && DateOnly.FromDateTime(plan.StartDate.Value).AddDays((weekNumber - 1) * 7) <= clientToday)
        {
            await this.SendProblemAsync(409, ErrorCodes.WeekAlreadyStarted,
                $"Week {weekNumber} has already started and can no longer be unpublished.", ct);
            return false;
        }

        // The check-then-write race (a session started between this read and the write) is accepted.
        var locks = await TrainingSessionLockLoader.LoadAsync(mongo, lockService, plan, clientToday, ct);

        if (locks.Any(sessionLock => sessionLock.WeekNumber == weekNumber && sessionLock.HasClientActivity))
        {
            await this.SendProblemAsync(409, ErrorCodes.WeekHasStartedSessions,
                $"The client has started a session in week {weekNumber}, so it can no longer be unpublished.", ct);
            return false;
        }

        return true;
    }
}
