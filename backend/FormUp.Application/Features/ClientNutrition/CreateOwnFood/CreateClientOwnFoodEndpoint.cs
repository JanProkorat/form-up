using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;

namespace FormUp.Application.Features.ClientNutrition.CreateOwnFood;

/// <summary>
/// Creates a food that belongs to the calling client, so they can log it right away. The typed values are
/// stored per 100 g without rounding, so logging the same amount reproduces exactly what was typed.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="timeProvider">Clock.</param>
internal sealed class CreateClientOwnFoodEndpoint(IMongoContext mongo, TimeProvider timeProvider)
    : Endpoint<CreateOwnFoodRequest, CreateOwnFoodResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/client/nutrition/foods");
        Roles(AppRoles.Client);
        Summary(s =>
        {
            s.Summary = "Create the client's own food";
            s.Description = "Creates a food only the caller (and a coach linked to them) can see. Nutrient values " +
                            "are given for the stated amount in grams and stored per 100 g.";
            s.Response<CreateOwnFoodResponse>(StatusCodes.Status200OK, "The created food");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid name, amount or nutrient value");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateOwnFoodRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var food = new Food
        {
            ExternalId = Guid.NewGuid(),
            Name = req.Name.Trim(),
            NutrientValue = new NutrientValue
            {
                Kcal = Per100(req.Kcal, req.AmountGrams),
                Protein = Per100(req.Protein, req.AmountGrams),
                Carbs = Per100(req.Carbs, req.AmountGrams),
                Fat = Per100(req.Fat, req.AmountGrams),
                Fiber = req.Fiber is { } fiber ? fiber * 100m / req.AmountGrams : null,
            },
            Category = FoodCategory.Other,
            Visibility = FoodVisibility.ClientOwned,
            ClientId = Guid.Parse(userId),
            NutritionistId = null,
            DateCreated = timeProvider.GetUtcNow().UtcDateTime,
        };

        await mongo.Foods.InsertOneAsync(food, cancellationToken: ct);

        await Send.OkAsync(CreateOwnFoodResponse.FromDocument(food, req.AmountGrams), ct);
    }

    private static decimal Per100(decimal? valueForAmount, decimal amountGrams) =>
        (valueForAmount ?? 0m) * 100m / amountGrams;
}
