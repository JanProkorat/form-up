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

namespace FormUp.Application.Features.TrainingTags.CreateTrainingTag;

/// <summary>
/// Creates a new training tag owned by the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class CreateTrainingTagEndpoint(IMongoContext mongo)
    : Endpoint<CreateTrainingTagRequest, TrainingTagDto>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/trainer/training-tags");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Create a training tag";
            s.Description = "Creates a new training tag owned by the calling trainer.";
            s.Response<TrainingTagDto>(StatusCodes.Status201Created, "Tag created");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response(StatusCodes.Status409Conflict, "A tag with this name already exists for the caller");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateTrainingTagRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var name = req.Name.Trim();

        var tag = new TrainingTag
        {
            ExternalId = Guid.NewGuid(),
            OwnerUserId = Guid.Parse(userId),
            Name = name,
            NormalizedName = name.ToLowerInvariant(),
            Version = 1,
            DateCreated = DateTime.UtcNow,
        };

        try
        {
            await mongo.TrainingTags.InsertOneAsync(tag, cancellationToken: ct);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            // The (OwnerUserId, NormalizedName) unique index caught a collision, including a
            // concurrent create racing this one.
            await this.SendProblemAsync(
                StatusCodes.Status409Conflict,
                ErrorCodes.TrainingTagNameAlreadyExists,
                "A tag with this name already exists.",
                ct);
            return;
        }

        await Send.ResponseAsync(TrainingTagDto.FromDocument(tag), StatusCodes.Status201Created, ct);
    }
}
