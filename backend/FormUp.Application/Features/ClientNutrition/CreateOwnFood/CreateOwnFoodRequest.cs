namespace FormUp.Application.Features.ClientNutrition.CreateOwnFood;

/// <summary>
/// Request for creating a food that belongs to the calling client. Nutrient values describe
/// <see cref="AmountGrams"/> of the food, exactly as the client typed them.
/// </summary>
public class CreateOwnFoodRequest
{
    /// <summary>Name of the food.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>The amount in grams the nutrient values below are given for.</summary>
    public decimal AmountGrams { get; set; }

    /// <summary>Energy in kilocalories for <see cref="AmountGrams"/>. Omitted counts as zero.</summary>
    public decimal? Kcal { get; set; }

    /// <summary>Protein in grams for <see cref="AmountGrams"/>. Omitted counts as zero.</summary>
    public decimal? Protein { get; set; }

    /// <summary>Carbohydrates in grams for <see cref="AmountGrams"/>. Omitted counts as zero.</summary>
    public decimal? Carbs { get; set; }

    /// <summary>Fat in grams for <see cref="AmountGrams"/>. Omitted counts as zero.</summary>
    public decimal? Fat { get; set; }

    /// <summary>Fibre in grams for <see cref="AmountGrams"/>. Omitted stays unknown.</summary>
    public decimal? Fiber { get; set; }
}
