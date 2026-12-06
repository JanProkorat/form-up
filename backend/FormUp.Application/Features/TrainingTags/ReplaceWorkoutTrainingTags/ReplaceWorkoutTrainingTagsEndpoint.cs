using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingTags.ReplaceWorkoutTrainingTags;

/// <summary>
/// Replaces the full set of tags the calling trainer has put on one workout template. The workout
/// may be the caller's own or another trainer's Public one — tagging is private metadata, never a
/// claim on the workout.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class ReplaceWorkoutTrainingTagsEndpoint(IMongoContext mongo)
    : Endpoint<ReplaceWorkoutTrainingTagsRequest, ReplaceWorkoutTrainingTagsResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/trainer/workout-templates/{WorkoutId}/tags");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Replace a workout's training tags";
            s.Description = "Replaces the full set of the caller's own tags on a workout template. "
                + "The workout may be the caller's own or another trainer's Public one.";
            s.Response<ReplaceWorkoutTrainingTagsResponse>(StatusCodes.Status200OK, "The resulting tag set");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound,
                "Workout not found or not readable by the caller, or one or more tags were not found");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(ReplaceWorkoutTrainingTagsRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var ownerUserId = Guid.Parse(userId);

        var workout = await WorkoutTemplateAccess.FindByExternalIdAsync(mongo, req.WorkoutId, ct);

        if (workout is null)
        {
            await this.SendLibraryNotFoundAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        if (await this.TryDenyReadAsync(
                ownerUserId, workout.OwnerTrainerId, workout.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        var distinctTagIds = req.TagIds.Distinct().ToList();
        var ownedTags = await TrainingTagLookup.FindOwnedTagsAsync(mongo, ownerUserId, distinctTagIds, ct);

        if (ownedTags.Count != distinctTagIds.Count)
        {
            await this.SendProblemAsync(
                StatusCodes.Status404NotFound,
                ErrorCodes.TrainingTagNotFound,
                "One or more tags were not found.",
                ct);
            return;
        }

        var update = Builders<WorkoutTagAssignment>.Update
            .Set(a => a.TagIds, distinctTagIds)
            .Set(a => a.DateUpdated, DateTime.UtcNow)
            .SetOnInsert(a => a.DateCreated, DateTime.UtcNow);

        await mongo.WorkoutTagAssignments.UpdateOneAsync(
            a => a.OwnerUserId == ownerUserId && a.WorkoutExternalId == req.WorkoutId,
            update,
            new UpdateOptions { IsUpsert = true },
            ct);

        await Send.OkAsync(new ReplaceWorkoutTrainingTagsResponse
        {
            WorkoutId = req.WorkoutId,
            Tags = ownedTags
                .OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase)
                .Select(TrainingTagDto.FromDocument)
                .ToList(),
        }, ct);
    }
}
