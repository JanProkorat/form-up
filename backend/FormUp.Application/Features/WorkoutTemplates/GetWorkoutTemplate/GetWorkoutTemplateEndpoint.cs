using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.GetWorkoutTemplate;

/// <summary>
/// Returns a single workout template the calling trainer owns or that another trainer made Public.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class GetWorkoutTemplateEndpoint(IMongoContext mongo)
    : Endpoint<GetWorkoutTemplateRequest, WorkoutTemplateResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/training/workout-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Get workout template";
            s.Description = "Returns a single workout template the caller owns or another trainer made Public. Another trainer's private template returns 404, identical to a genuinely missing template.";
            s.Response<WorkoutTemplateResponse>(StatusCodes.Status200OK, "Workout template detail");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response(StatusCodes.Status404NotFound, "Workout template not found, or another trainer's private template");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(GetWorkoutTemplateRequest req, CancellationToken ct)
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

        if (await this.TryDenyReadAsync(
                trainerId, template.OwnerTrainerId, template.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        var tags = (await TrainingTagLookup.GetTagsByWorkoutIdAsync(mongo, trainerId, [template.ExternalId], ct))
            .GetValueOrDefault(template.ExternalId);

        await Send.OkAsync(WorkoutTemplateResponse.FromDocument(template, trainerId, tags), ct);
    }
}
