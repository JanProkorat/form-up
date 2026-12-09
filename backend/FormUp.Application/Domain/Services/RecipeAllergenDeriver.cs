using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Derives a recipe's allergens from the foods it is made of.
/// </summary>
public static class RecipeAllergenDeriver
{
    /// <summary>
    /// Union of the allergens of the recipe's ingredient foods, in enum order. Ingredients with no
    /// matching food in <paramref name="foodLookup"/> contribute nothing.
    /// </summary>
    public static List<Allergen> DeriveAllergens(Recipe recipe, IReadOnlyDictionary<Guid, Food> foodLookup) =>
        recipe.Foods
            .Where(mealFood => foodLookup.ContainsKey(mealFood.FoodExternalId))
            .SelectMany(mealFood => FoodEnumListMapping.ParseStoredNames<Allergen>(foodLookup[mealFood.FoodExternalId].Allergens))
            .Distinct()
            .Order()
            .ToList();
}
