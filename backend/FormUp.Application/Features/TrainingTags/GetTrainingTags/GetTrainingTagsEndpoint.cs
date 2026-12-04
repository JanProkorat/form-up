using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingTags.GetTrainingTags;

/// <summary>
/// Lists the training tags owned by the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
internal sealed class GetTrainingTagsEndpoint(IMongoContext mongo)
    : EndpointWithoutRequest<GetTrainingTagsResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/trainer/training-tags");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "List training tags";
            s.Description = "Returns every training tag owned by the calling trainer.";
            s.Response<GetTrainingTagsResponse>(StatusCodes.Status200OK, "The caller's training tags");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(AppClaims.UserId), out var ownerUserId))
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var tags = await mongo.TrainingTags
            .Find(t => t.OwnerUserId == ownerUserId)
            .ToListAsync(ct);

        await Send.OkAsync(new GetTrainingTagsResponse
        {
            Tags = tags
                .OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase)
                .Select(TrainingTagDto.FromDocument)
                .ToList(),
        }, ct);
    }
}
