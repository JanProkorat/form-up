using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlanTemplates.CreateTemplateFromPlan;

/// <summary>
/// Saves an existing training plan as a new template owned by the caller, stripping every
/// client-only field (<c>ClientId</c>, <c>Status</c>, <c>StartDate</c>, publish/complete dates,
/// <c>QuestionnaireResponseId</c>, <c>TargetWeightKg</c>). <c>Difficulty</c> and
/// <c>TrainingDays</c> come from the plan; a plan without training days falls back to the days
/// that have sessions.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="timeProvider">Injected time source for audit timestamps.</param>
/// <param name="linkAuthorizationService">Resolves link capabilities — authorship identifies the
/// source plan, the caller's live link to its client decides access.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class CreateTrainingPlanTemplateFromPlanEndpoint(
    IMongoContext mongo,
    TimeProvider timeProvider,
    IClientLinkAuthorizationService linkAuthorizationService)
    : Endpoint<CreateTrainingPlanTemplateFromPlanRequest, TrainingPlanTemplateSummaryDto>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/plan-templates/from-plan");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Save a training plan as a template";
            s.Description = "Copies an existing plan's content into a new template, dropping client-only fields.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateTrainingPlanTemplateFromPlanRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var ownerId = Guid.Parse(userId);

        // TrainingPlan is not an ILibraryDocument, so ownership is checked directly against
        // TrainerId in the fetch filter — a missing plan and an unowned plan are
        // indistinguishable, both routed through the same shaped 404 this library uses.
        var filter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId)
                     & Builders<TrainingPlan>.Filter.Eq(p => p.TrainerId, ownerId);

        using var cursor = await mongo.TrainingPlans.FindAsync(filter, cancellationToken: ct);
        var plan = await cursor.FirstOrDefaultAsync(ct);

        if (plan is null)
        {
            await this.SendLibraryNotFoundAsync(TrainingPlanTemplateLibrary.Denial, ct);
            return;
        }

        // Authorship is permanent; the collaboration is not. Require the caller's link to the
        // plan's client to still grant training access, routed through the same shaped 404.
        // plan.ClientId is ApplicationUser.Id (#840) — the UserId-addressed overload.
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientUserIdAsync(
            ownerId, plan.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            await this.SendLibraryNotFoundAsync(TrainingPlanTemplateLibrary.Denial, ct);
            return;
        }

        var weeks = TemplateContentCloner.CloneWeeksFromPlan(plan.Weeks);

        var trainingDays = plan.TrainingDays.Count > 0
            ? [.. plan.TrainingDays]
            : TrainingPlanTemplateStats.DaysWithSessions(weeks);

        var template = new TrainingPlanTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = ownerId,
            Name = req.Name,
            Description = req.Description,
            Goal = TrainingTemplateGoalMapping.FromPrimaryGoal(plan.Goal),
            Difficulty = plan.Difficulty,
            Weeks = weeks,
            WeekCount = weeks.Count,
            TrainingDays = trainingDays,
            DaysPerWeek = TrainingPlanTemplateStats.ComputeDaysPerWeek(trainingDays, weeks),
            Visibility = req.Visibility,
            Version = 1,
            DateCreated = timeProvider.GetUtcNow().UtcDateTime
        };

        await mongo.TrainingPlanTemplates.InsertOneAsync(template, cancellationToken: ct);

        await HttpContext.Response.SendAsync(
            TrainingPlanTemplateSummaryDto.FromDocument(template, ownerId, 0), 201, cancellation: ct);
    }
}
