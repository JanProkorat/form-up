using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingTags.DeleteTrainingTag;

/// <summary>
/// Deletes a training tag and pulls it out of every assignment that references it.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class DeleteTrainingTagEndpoint(IMongoContext mongo) : Endpoint<DeleteTrainingTagRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/trainer/training-tags/{TagId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Delete a training tag";
            s.Description = "Permanently deletes a training tag and removes it from every exercise "
                + "assignment that references it. Only the owning trainer may delete.";
            s.Response(StatusCodes.Status204NoContent, "Tag deleted");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response(StatusCodes.Status404NotFound, "Tag not found, or owned by a different trainer");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteTrainingTagRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var ownerUserId = Guid.Parse(userId);

        var tag = await mongo.TrainingTags
            .Find(t => t.ExternalId == req.TagId && t.OwnerUserId == ownerUserId)
            .FirstOrDefaultAsync(ct);

        if (tag is null)
        {
            await this.SendProblemAsync(
                StatusCodes.Status404NotFound, ErrorCodes.TrainingTagNotFound, "Training tag not found.", ct);
            return;
        }

        await mongo.TrainingTags.DeleteOneAsync(
            t => t.ExternalId == req.TagId && t.OwnerUserId == ownerUserId, ct);

        // Best-effort cleanup: a dangling id left by a racing write is harmless because reads
        // join to existing tags only.
        await mongo.TrainingTagAssignments.UpdateManyAsync(
            a => a.OwnerUserId == ownerUserId && a.TagIds.Contains(req.TagId),
            Builders<TrainingTagAssignment>.Update.Pull(a => a.TagIds, req.TagId),
            cancellationToken: ct);

        await mongo.WorkoutTagAssignments.UpdateManyAsync(
            a => a.OwnerUserId == ownerUserId && a.TagIds.Contains(req.TagId),
            Builders<WorkoutTagAssignment>.Update.Pull(a => a.TagIds, req.TagId),
            cancellationToken: ct);

        await Send.NoContentAsync(ct);
    }
}
