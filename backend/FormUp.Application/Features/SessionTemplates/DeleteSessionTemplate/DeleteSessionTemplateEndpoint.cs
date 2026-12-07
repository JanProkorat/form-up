using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.DeleteSessionTemplate;

/// <summary>
/// Permanently deletes a session template owned by the calling trainer. Hard delete — this
/// library has no archived/soft-delete member (see <c>ILibraryDocument</c>'s remarks).
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class DeleteSessionTemplateEndpoint(IMongoContext mongo)
    : Endpoint<DeleteSessionTemplateRequest, object>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/training/session-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Description(b => b.WithName(nameof(DeleteSessionTemplateEndpoint)));
        Summary(s =>
        {
            s.Summary = "Delete session template";
            s.Description = "Permanently deletes a session template owned by the calling trainer. Takes the expected version as the version query parameter. Visibility never grants write access.";
            s.Response(StatusCodes.Status204NoContent, "Session template deleted");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Missing or invalid version");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Session template not found, or another owner's private template");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Version conflict: the template was modified by another request");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteSessionTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var template = await this.LoadLibraryEntryForWriteOrRespondAsync(
            mongo.SessionTemplates, req.TemplateId, trainerId, SessionTemplateErrors.Denial, ct);

        if (template is null)
        {
            return;
        }

        // The denial above runs before the version comparison, so a non-owner learns nothing from the 409.
        if (template.Version != req.Version)
        {
            await this.SendLibraryVersionConflictAsync(SessionTemplateErrors.Denial, ct);
            return;
        }

        var deleted = await mongo.SessionTemplates.DeleteOneAsync(
            Builders<SessionTemplate>.Filter.Eq(t => t.ExternalId, template.ExternalId)
            & Builders<SessionTemplate>.Filter.Eq(t => t.Version, req.Version),
            ct);

        if (deleted.DeletedCount == 0)
        {
            await this.SendLibraryVersionConflictAsync(SessionTemplateErrors.Denial, ct);
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
