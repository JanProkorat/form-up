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
using Microsoft.EntityFrameworkCore;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlans.CopyTrainingPlan;

/// <summary>
/// Copies a training plan the caller authored to the same or another linked client as a new Draft
/// plan. Every denial of the source or the target is a bodiless 404.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="linkAuthorizationService">Resolves the trainer-client link's CanViewTrainingPlans permission.</param>
/// <param name="db">PostgreSQL context for the target client lookup.</param>
/// <param name="timeProvider">Injected time source for audit timestamps.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class CopyTrainingPlanEndpoint(
    IMongoContext mongo,
    IClientLinkAuthorizationService linkAuthorizationService,
    IApplicationDbContext db,
    TimeProvider timeProvider)
    : Endpoint<CopyTrainingPlanRequest, CopyTrainingPlanResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/plans/{PlanId}/copy");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Copy a training plan to a client";
            s.Description = "Creates a new Draft plan for the same or another linked client from a plan the caller authored. Every week starts as Draft.";
            s.Response<CopyTrainingPlanResponse>(StatusCodes.Status201Created, "The new Draft plan");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden,
                "The subscription does not include plans (SUBSCRIPTION_REQUIRED), or the target client is over the Free plan's client limit (CLIENT_OVER_PLAN_LIMIT)");
            s.Response(StatusCodes.Status404NotFound, "Source plan or target client not found, or not accessible to the caller");
            s.Response(StatusCodes.Status409Conflict, "The start date window overlaps another plan of the target client (PLAN_OVERLAP)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CopyTrainingPlanRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var source = await this.LoadOwnedTrainingPlanIfAllowedAsync(
            mongo, linkAuthorizationService, req.PlanId, trainerId, ct);

        if (source is null)
        {
            return;
        }

        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientPublicIdAsync(
            trainerId, req.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        // After the source and target lookups, so a missing or foreign plan or client still answers 404.
        if (await this.RespondIfFeatureNotEntitledAsync(
                db, trainerId, entitlements => entitlements.CanCreatePlans,
                "The current subscription does not include creating plans.", ct))
        {
            return;
        }

        var targetClientUserId = await db.ClientProfiles
            .AsNoTracking()
            .Where(cp => cp.PublicId == req.ClientId)
            .Select(cp => (Guid?)cp.UserId)
            .FirstOrDefaultAsync(ct);

        if (targetClientUserId is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (await this.RespondIfClientOverPlanLimitAsync(db, trainerId, targetClientUserId.Value, ct))
        {
            return;
        }

        var startDate = req.StartDate.HasValue
            ? DateTime.SpecifyKind(req.StartDate.Value.Date, DateTimeKind.Utc)
            : (DateTime?)null;

        if (startDate.HasValue && await HasOverlappingPlanAsync(
                targetClientUserId.Value, startDate.Value, source.Weeks.Count, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.PlanOverlap,
                "The selected date range overlaps an existing plan for this client.", ct);
            return;
        }

        var plan = new TrainingPlan
        {
            ExternalId = Guid.NewGuid(),
            ClientId = targetClientUserId.Value,
            TrainerId = trainerId,
            Name = req.Name ?? source.Name,
            Description = source.Description,
            Difficulty = source.Difficulty,
            TrainingDays = [.. source.TrainingDays],
            Status = TrainingPlanStatus.Draft,
            Goal = source.Goal,
            TargetWeightKg = targetClientUserId.Value == source.ClientId ? source.TargetWeightKg : null,
            SourceTemplateId = source.SourceTemplateId,
            Weeks = TemplateContentCloner.CloneWeeksPlanToPlan(source.Weeks),
            Version = 1,
            DateCreated = timeProvider.GetUtcNow().UtcDateTime,
            StartDate = startDate
        };

        await mongo.TrainingPlans.InsertOneAsync(plan, cancellationToken: ct);

        await Send.ResponseAsync(new CopyTrainingPlanResponse
        {
            PlanId = plan.ExternalId,
            ClientId = req.ClientId,
            Name = plan.Name,
            Status = plan.Status.ToString(),
            DateCreated = plan.DateCreated
        }, StatusCodes.Status201Created, ct);
    }

    private async Task<bool> HasOverlappingPlanAsync(
        Guid clientUserId, DateTime startDate, int weekCount, CancellationToken ct)
    {
        var filter = Builders<TrainingPlan>.Filter.Eq(p => p.ClientId, clientUserId)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.Status, TrainingPlanStatus.Archived)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.Status, TrainingPlanStatus.Completed)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.StartDate, null);

        using var cursor = await mongo.TrainingPlans.FindAsync(filter, cancellationToken: ct);
        var existingPlans = await cursor.ToListAsync(ct);

        return existingPlans.Any(p =>
            PlanWindowResolver.WindowsOverlap(startDate, weekCount, p.StartDate!.Value, p.Weeks.Count));
    }
}
