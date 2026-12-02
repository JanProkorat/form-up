using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Automations.Shared;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace FormUp.Application.Features.Automations.CreateAutomationRule;

/// <summary>
/// Creates a global automation rule owned by the caller.
/// </summary>
/// <param name="db">Application database context.</param>
/// <param name="entitlementService">Resolves the coach's subscription entitlements.</param>
[RemovedCoachRole(RemovedCoachRoleMode.Refuse)]
public class CreateAutomationRuleEndpoint(IApplicationDbContext db, EntitlementService entitlementService)
    : Endpoint<CreateAutomationRuleRequest, AutomationRuleDto>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/trainer/automations/rules");
        Roles(AppRoles.Trainer, AppRoles.Nutritionist);
        Summary(s =>
        {
            s.Summary = "Create an automation rule";
            s.Description = "Creates a global rule. A missing audience means all clients.";
            s.Responses[StatusCodes.Status200OK] = "The created rule";
            s.Responses[StatusCodes.Status400BadRequest] =
                "Invalid rule, the questionnaire is inactive, the check-in fields do not match the form, or a payment action and event do not go together";
            s.Responses[StatusCodes.Status401Unauthorized] = "Missing or invalid credentials";
            s.Responses[StatusCodes.Status403Forbidden] = "The coach's subscription does not include weekly check-ins or, for a payment rule, payments (PAYMENTS_NOT_ENTITLED)";
            s.Responses[StatusCodes.Status404NotFound] =
                "Caller has no professional profile, or the questionnaire, tag or a chosen client was not found";
            s.Responses[StatusCodes.Status409Conflict] = "The coach already has an enabled check-in rule";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateAutomationRuleRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var profile = await this.LoadCallerProfileOrRespondAsync(db, Guid.Parse(userId), ct);

        if (profile is null)
        {
            return;
        }

        var (questionnaireOk, questionnaireId, isCheckIn) =
            await this.ResolveQuestionnaireOrRespondAsync(db, Guid.Parse(userId), req, ct);

        if (!questionnaireOk)
        {
            return;
        }

        if (isCheckIn && req.Enabled && await this.RespondIfCheckInNotEntitledAsync(entitlementService, profile.Id, false, ct))
        {
            return;
        }

        if (await this.RespondIfPaymentsNotEntitledAsync(entitlementService, profile.Id, req.ActionType, req.Enabled, ct))
        {
            return;
        }

        var audience = await this.ResolveAudienceOrRespondAsync(
            db, profile, req, req.Audience ?? AutomationAudience.All, ct);

        if (audience is null)
        {
            return;
        }

        var rule = new AutomationRule
        {
            PublicId = Guid.NewGuid(),
            OwnerProfessionalProfileId = profile.Id,
            Name = req.Name.Trim(),
            ActionType = req.ActionType,
            QuestionnaireId = questionnaireId,
            Audience = audience.Value.Audience,
            AudienceTagId = audience.Value.TagId,
            AudienceClients = audience.Value.ClientProfileIds
                .Select(id => new AutomationRuleAudienceClient { ClientProfileId = id })
                .ToList(),
        };
        AutomationRuleWriter.Apply(rule, req, isCheckIn);

        await using var transaction = await db.BeginTransactionAsync(ct);

        if (isCheckIn && rule.Enabled)
        {
            await db.LockProfessionalProfileAsync(profile.Id, ct);

            if (await this.RespondIfCheckInRuleExistsAsync(db, profile.Id, null, ct))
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
