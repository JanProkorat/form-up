using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Automations.Shared;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace FormUp.Application.Features.Automations.CreateClientAutomationRule;

/// <summary>
/// Adds an automation rule that applies to one client only.
/// </summary>
/// <param name="db">Application database context.</param>
/// <param name="linkAuthorizationService">Resolves link capabilities.</param>
/// <param name="entitlementService">Resolves the coach's subscription entitlements.</param>
[RemovedCoachRole(RemovedCoachRoleMode.Refuse)]
public class CreateClientAutomationRuleEndpoint(
    IApplicationDbContext db,
    IClientLinkAuthorizationService linkAuthorizationService,
    EntitlementService entitlementService)
    : Endpoint<CreateClientAutomationRuleRequest, AutomationRuleDto>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/trainer/clients/{ClientId}/automations");
        Roles(AppRoles.Trainer, AppRoles.Nutritionist);
        Summary(s =>
        {
            s.Summary = "Add a client-only automation rule";
            s.Description = "Creates a rule that applies to this client only.";
            s.Responses[StatusCodes.Status200OK] = "The created rule";
            s.Responses[StatusCodes.Status400BadRequest] =
                "Invalid rule, the questionnaire is inactive, the check-in fields do not match the form, or a payment action and event do not go together";
            s.Responses[StatusCodes.Status401Unauthorized] = "Missing or invalid credentials";
            s.Responses[StatusCodes.Status403Forbidden] = "The live link grants no access, or the subscription does not include weekly check-ins or, for a payment rule, payments (PAYMENTS_NOT_ENTITLED)";
            s.Responses[StatusCodes.Status404NotFound] = "No live link to the client, or the questionnaire was not found";
            s.Responses[StatusCodes.Status409Conflict] = "The coach already has an enabled check-in rule";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateClientAutomationRuleRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var context = await this.LoadClientContextOrRespondAsync(
            db, linkAuthorizationService, Guid.Parse(userId), req.ClientId, ct);

        if (context is null)
        {
            return;
        }

        var (questionnaireOk, questionnaireId, isCheckIn) =
            await this.ResolveQuestionnaireOrRespondAsync(db, Guid.Parse(userId), req, ct);

        if (!questionnaireOk)
        {
            return;
        }

        if (isCheckIn && req.Enabled
            && await this.RespondIfCheckInNotEntitledAsync(entitlementService, context.Profile.Id, false, ct))
        {
            return;
        }

        if (await this.RespondIfPaymentsNotEntitledAsync(entitlementService, context.Profile.Id, req.ActionType, req.Enabled, ct))
        {
            return;
        }

        var rule = new AutomationRule
        {
            PublicId = Guid.NewGuid(),
            OwnerProfessionalProfileId = context.Profile.Id,
            ClientProfileId = context.Client.Id,
            Name = req.Name.Trim(),
            ActionType = req.ActionType,
            QuestionnaireId = questionnaireId,
            Audience = AutomationAudience.All,
        };
        AutomationRuleWriter.Apply(rule, req, isCheckIn);

        await using var transaction = await db.BeginTransactionAsync(ct);

        if (isCheckIn && rule.Enabled)
        {
            await db.LockProfessionalProfileAsync(context.Profile.Id, ct);

            if (await this.RespondIfCheckInRuleExistsAsync(db, context.Profile.Id, null, ct))
            {
                return;
            }
        }

        db.AutomationRules.Add(rule);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var saved = await db.AutomationRules
            .AsNoTracking()
            .Where(r => r.Id == rule.Id)
            .WithDetails()
            .FirstAsync(ct);

        await Send.OkAsync(AutomationRuleDto.FromEntity(saved), ct);
    }
}
