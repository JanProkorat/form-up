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

namespace FormUp.Application.Features.TrainingTags.UpdateTrainingTag;

/// <summary>
/// Renames a training tag. Only the owning trainer may rename.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class UpdateTrainingTagEndpoint(IMongoContext mongo)
    : Endpoint<UpdateTrainingTagRequest, TrainingTagDto>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/trainer/training-tags/{TagId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Rename a training tag";
            s.Description = "Renames a training tag. Only the owning trainer may rename.";
            s.Response<TrainingTagDto>(StatusCodes.Status200OK, "Tag renamed");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response(StatusCodes.Status404NotFound, "Tag not found, or owned by a different trainer");
            s.Response(StatusCodes.Status409Conflict, "A different tag with this name already exists for the caller");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateTrainingTagRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var ownerUserId = Guid.Parse(userId);

        // Owner-filtered query: another coach's tag is indistinguishable from a missing one.
        var tag = await mongo.TrainingTags
            .Find(t => t.ExternalId == req.TagId && t.OwnerUserId == ownerUserId)
            .FirstOrDefaultAsync(ct);

        if (tag is null)
        {
            await this.SendProblemAsync(
                StatusCodes.Status404NotFound, ErrorCodes.TrainingTagNotFound, "Training tag not found.", ct);
            return;
        }

        var name = req.Name.Trim();
        var normalizedName = name.ToLowerInvariant();

        var update = Builders<TrainingTag>.Update
            .Set(t => t.Name, name)
            .Set(t => t.NormalizedName, normalizedName)
            .Set(t => t.DateUpdated, DateTime.UtcNow)
            .Inc(t => t.Version, 1);

        try
        {
            await mongo.TrainingTags.UpdateOneAsync(
                t => t.ExternalId == req.TagId && t.OwnerUserId == ownerUserId,
                update,
                cancellationToken: ct);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            await this.SendProblemAsync(
                StatusCodes.Status409Conflict,
                ErrorCodes.TrainingTagNameAlreadyExists,
                "A tag with this name already exists.",
                ct);
            return;
        }

        tag.Name = name;

        await Send.OkAsync(TrainingTagDto.FromDocument(tag), ct);
    }
}
