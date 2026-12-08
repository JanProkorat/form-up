using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.DismissSessionAttention;

/// <summary>
/// Clears the attention flags on one of the caller's sessions without changing the session.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class DismissSessionAttentionEndpoint(IMongoContext mongo)
    : Endpoint<DismissSessionAttentionRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/session-templates/{TemplateId}/attention/dismiss");
        Roles(AppRoles.Trainer);
        DontCatchExceptions();
        Summary(s =>
        {
            s.Summary = "Dismiss session attention flags";
            s.Description = "Clears the exercise and workout change flags on the caller's own session. Does not bump the Version. "
                + "Another trainer's private session returns 404, identical to a missing one; their public session returns 403.";
            s.Response(StatusCodes.Status204NoContent, "Flags cleared (also when there were none)");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Session not found, or another trainer's private session");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DismissSessionAttentionRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var template = await this.LoadLibraryEntryForWriteOrRespondAsync(
            mongo.SessionTemplates, req.TemplateId, Guid.Parse(userId), SessionTemplateErrors.Denial, ct);

        if (template is null)
        {
            return;
        }

        await mongo.SessionTemplates.UpdateOneAsync(
            Builders<SessionTemplate>.Filter.Eq(t => t.ExternalId, req.TemplateId),
            Builders<SessionTemplate>.Update.Set(t => t.Attention, []),
            cancellationToken: ct);

        await Send.NoContentAsync(ct);
    }
}
