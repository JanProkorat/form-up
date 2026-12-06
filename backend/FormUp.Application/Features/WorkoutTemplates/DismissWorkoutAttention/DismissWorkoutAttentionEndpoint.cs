using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.DismissWorkoutAttention;

/// <summary>
/// Clears the attention flags on one of the caller's workouts without changing the workout.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class DismissWorkoutAttentionEndpoint(IMongoContext mongo)
    : Endpoint<DismissWorkoutAttentionRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/workout-templates/{TemplateId}/attention/dismiss");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Dismiss workout attention flags";
            s.Description = "Clears the exercise-change flags on the caller's own workout. Does not bump the Version. "
                + "Another trainer's private workout returns 404, identical to a missing one; their public workout returns 403.";
            s.Response(StatusCodes.Status204NoContent, "Flags cleared (also when there were none)");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Workout not found, or another trainer's private workout");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DismissWorkoutAttentionRequest req, CancellationToken ct)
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

        if (await this.TryDenyWriteAsync(
                trainerId, template.OwnerTrainerId, template.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        await mongo.WorkoutTemplates.UpdateOneAsync(
            Builders<WorkoutTemplate>.Filter.Eq(t => t.ExternalId, req.TemplateId),
            Builders<WorkoutTemplate>.Update.Set(t => t.Attention, []),
            cancellationToken: ct);

        await Send.NoContentAsync(ct);
    }
}
