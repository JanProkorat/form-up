using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingTags.ReplaceExerciseTrainingTags;

/// <summary>
/// Replaces the full set of tags the calling trainer has put on one exercise. The exercise may be
/// a system exercise, the caller's own, or another coach's Shared one — tagging is private
/// metadata, never a claim on the exercise.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class ReplaceExerciseTrainingTagsEndpoint(IMongoContext mongo)
    : Endpoint<ReplaceExerciseTrainingTagsRequest, ReplaceExerciseTrainingTagsResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/trainer/exercises/{ExerciseId}/tags");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Replace an exercise's training tags";
            s.Description = "Replaces the full set of the caller's own tags on an exercise. "
                + "The exercise may be a system exercise, the caller's own, or another coach's Shared one.";
            s.Response<ReplaceExerciseTrainingTagsResponse>(StatusCodes.Status200OK, "The resulting tag set");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response(StatusCodes.Status404NotFound,
                "Exercise not found or not visible to the caller, or one or more tags were not found");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(ReplaceExerciseTrainingTagsRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var ownerUserId = scope.UserId;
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

        var exerciseFilter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true)
            & scope.ExerciseFilter();

        if (!await mongo.Exercises.Find(exerciseFilter).AnyAsync(ct))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var update = Builders<TrainingTagAssignment>.Update
            .Set(a => a.TagIds, distinctTagIds)
            .Set(a => a.DateUpdated, DateTime.UtcNow)
            .SetOnInsert(a => a.DateCreated, DateTime.UtcNow);

        await mongo.TrainingTagAssignments.UpdateOneAsync(
            a => a.OwnerUserId == ownerUserId && a.ExerciseExternalId == req.ExerciseId,
            update,
            new UpdateOptions { IsUpsert = true },
            ct);

        await Send.OkAsync(new ReplaceExerciseTrainingTagsResponse
        {
            ExerciseId = req.ExerciseId,
            Tags = ownedTags
                .OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase)
                .Select(TrainingTagDto.FromDocument)
                .ToList(),
        }, ct);
    }
}
