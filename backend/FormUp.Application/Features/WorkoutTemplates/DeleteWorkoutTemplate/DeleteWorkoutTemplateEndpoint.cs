using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;

/// <summary>
/// Deletes a workout template owned by the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class DeleteWorkoutTemplateEndpoint(IMongoContext mongo)
    : Endpoint<DeleteWorkoutTemplateRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/training/workout-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Delete workout template";
            s.Description = "Permanently deletes a workout template the caller owns. Takes the expected version as the version query parameter. Another trainer's private template returns 404, identical to a genuinely missing template; another trainer's public template returns 403.";
            s.Response(StatusCodes.Status204NoContent, "Workout template deleted");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Missing or invalid version");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Workout template not found, or another trainer's private template");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Version conflict: the template was modified by another request");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteWorkoutTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var template = await WorkoutTemplateAccess.FindByExternalIdAsync(mongo, req.TemplateId, ct);

        if (template is null)
        {
            await this.SendLibraryNotFoundAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // The denial runs before the version comparison so a non-owner learns nothing from the 409.
        if (await this.TryDenyWriteAsync(
                trainerId, template.OwnerTrainerId, template.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        if (template.Version != req.Version)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        var deleted = await mongo.WorkoutTemplates.DeleteOneAsync(
            Builders<WorkoutTemplate>.Filter.Eq(t => t.ExternalId, req.TemplateId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Version, req.Version),
            cancellationToken: ct);

        if (deleted.DeletedCount == 0)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // Tag assignments of every trainer who tagged this workout are now dangling.
        await mongo.WorkoutTagAssignments.DeleteManyAsync(
            a => a.WorkoutExternalId == req.TemplateId, ct);

        await Send.NoContentAsync(ct);
    }
}
