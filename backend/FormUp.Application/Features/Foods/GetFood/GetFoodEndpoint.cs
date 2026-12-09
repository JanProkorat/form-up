using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Foods.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.Foods.GetFood;

/// <summary>
/// Retrieves a single food item by its external ID.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class GetFoodEndpoint(IMongoContext mongo) : Endpoint<GetFoodRequest, FoodSummary>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/foods/{FoodId}");
        Summary(s =>
        {
            s.Summary = "Get food by ID";
            s.Description = "Returns a single food item by its public identifier. "
                + "Private foods are only accessible to their creator; other nutritionists receive 404. "
                + "Clients can still read private foods referenced by their nutrition plans. "
                + "A client's own food is readable by that client and by a coach with a live nutrition link to "
                + "them; everyone else receives 404.";
            s.Response<FoodSummary>(StatusCodes.Status200OK, "Food detail");
            s.Responses[StatusCodes.Status404NotFound] = "Food not found, soft-deleted, or not visible to the caller";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(GetFoodRequest req, CancellationToken ct)
    {
        var userIdClaim = User.FindFirstValue(AppClaims.UserId);
        Guid? currentUserId = Guid.TryParse(userIdClaim, out var parsed) ? parsed : null;

        var filterBuilder = Builders<Food>.Filter;

        var filter = filterBuilder.Eq(f => f.ExternalId, req.FoodId)
            & filterBuilder.Eq(f => f.IsDeleted, false);

        // Library gates (system-only admin, own-or-public nutritionist). A client-owned food is let through
        // the query and decided separately after the read, so neither gate can mistake it for a system food.
        var libraryGate = filterBuilder.Empty;

        if (User.IsAdminOnly())
        {
            libraryGate &= filterBuilder.Eq(f => f.NutritionistId, null);
        }

        // Private foods are hidden from other nutritionists. Gated in the query rather than after
        // the read, matching the three own-or-public sites #992 guarded. Non-nutritionists (e.g. a
        // client consuming a plan) are exempt, so foods a nutrition plan references stay readable.
        // Public and Private are the only library visibilities, so Eq(Public) is the exact complement of
        // the "not Private" test.
        if (User.IsInRole(AppRoles.Nutritionist))
        {
            // The ownership term is suppressed entirely for an absent or zero-uuid caller id, so a
            // food storing no owner can no longer match as "owned by the caller" — which is what
            // the in-memory null != null comparison silently allowed (#1010).
            libraryGate &= currentUserId is null || currentUserId == Guid.Empty
                ? filterBuilder.Eq(f => f.Visibility, FoodVisibility.Public)
                : filterBuilder.Or(
                    filterBuilder.Eq(f => f.NutritionistId, currentUserId),
                    filterBuilder.Eq(f => f.Visibility, FoodVisibility.Public));
        }

        filter &= filterBuilder.Or(filterBuilder.Eq(f => f.Visibility, FoodVisibility.ClientOwned), libraryGate);

        using var cursor = await mongo.Foods.FindAsync(filter, cancellationToken: ct);
        var food = await cursor.FirstOrDefaultAsync(ct);

        if (food is null || (food.Visibility == FoodVisibility.ClientOwned && !await CanReadClientOwnedAsync(food, currentUserId, ct)))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var language = HttpContext.Request.Headers.AcceptLanguage.FirstOrDefault()
            ?.Split(',').FirstOrDefault()?.Trim().Split('-').FirstOrDefault();

        var tags = currentUserId.HasValue
            ? (await FoodTagLookup.GetTagsByFoodIdAsync(mongo, currentUserId.Value, [food.ExternalId], ct))
                .GetValueOrDefault(food.ExternalId, [])
            : [];

        await Send.OkAsync(FoodSummary.FromDocument(food, language, currentUserId, tags), ct);
    }

    /// <summary>
    /// A client's own food is readable by that client, or by a caller with a live link to them that grants
    /// nutrition-plan access. Admins and every other caller get no access.
    /// </summary>
    private async Task<bool> CanReadClientOwnedAsync(Food food, Guid? currentUserId, CancellationToken ct)
    {
        if (currentUserId is null || currentUserId == Guid.Empty || food.ClientId is null)
        {
            return false;
        }

        if (food.ClientId == currentUserId)
        {
            return true;
        }

        var capabilities = await Resolve<IClientLinkAuthorizationService>()
            .GetCapabilitiesByClientUserIdAsync(currentUserId.Value, food.ClientId.Value, ct);

        return capabilities is { CanViewNutritionPlans: true };
    }
}
