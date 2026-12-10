using FormUp.Application.Domain.Documents;

namespace FormUp.Application.Features.ClientNutrition.CreateOwnFood;

/// <summary>
/// The food created for the calling client.
/// </summary>
public class CreateOwnFoodResponse
{
    /// <summary>Public id of the new food; pass it as the food id when logging.</summary>
    public Guid FoodId { get; set; }

    /// <summary>Stored name of the food.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>The amount in grams the client gave the values for.</summary>
    public decimal? AmountGrams { get; set; }

    /// <summary>Stored nutrient values per 100 grams.</summary>
    public OwnFoodNutrientsPer100g NutrientValue { get; set; } = new();

    /// <summary>Maps the stored food to the response.</summary>
    /// <param name="food">The created food.</param>
    /// <param name="amountGrams">The amount the values were typed for.</param>
    public static CreateOwnFoodResponse FromDocument(Food food, decimal amountGrams) => new()
    {
        FoodId = food.ExternalId,
        Name = food.Name,
        AmountGrams = amountGrams,
        NutrientValue = new OwnFoodNutrientsPer100g
        {
            Kcal = food.NutrientValue.Kcal,
            Protein = food.NutrientValue.Protein,
            Carbs = food.NutrientValue.Carbs,
            Fat = food.NutrientValue.Fat,
            Fiber = food.NutrientValue.Fiber,
        },
    };
}

/// <summary>
/// Nutrient values per 100 grams of a client's own food.
/// </summary>
public class OwnFoodNutrientsPer100g
{
    /// <summary>Energy in kilocalories per 100 grams.</summary>
    public decimal Kcal { get; set; }

    /// <summary>Protein in grams per 100 grams.</summary>
    public decimal Protein { get; set; }

    /// <summary>Carbohydrates in grams per 100 grams.</summary>
    public decimal Carbs { get; set; }

    /// <summary>Fat in grams per 100 grams.</summary>
    public decimal Fat { get; set; }

    /// <summary>Fibre in grams per 100 grams; null when not given.</summary>
    public decimal? Fiber { get; set; }
}
