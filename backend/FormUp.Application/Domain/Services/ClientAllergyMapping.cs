using System.Text;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Maps the client's free-text onboarding allergy list (comma-separated option keys or cs/en/de labels)
/// to the EU <see cref="Allergen"/> set. Unrecognised tokens and "none" are ignored.
/// </summary>
public static class ClientAllergyMapping
{
    private static readonly Dictionary<string, Allergen[]> Table = BuildTable();

    /// <summary>
    /// Parses a stored comma list into distinct allergens in enum order.
    /// </summary>
    /// <param name="storedCommaList">Raw <c>ClientOnboardingData.Allergies</c> value; may be null or empty.</param>
    public static IReadOnlyList<Allergen> Map(string? storedCommaList)
    {
        if (string.IsNullOrWhiteSpace(storedCommaList))
        {
            return [];
        }

        return storedCommaList
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(token => token.Normalize(NormalizationForm.FormC))
            .Where(Table.ContainsKey)
            .SelectMany(token => Table[token])
            .Distinct()
            .Order()
            .ToList();
    }

    private static Dictionary<string, Allergen[]> BuildTable()
    {
        var table = new Dictionary<string, Allergen[]>(StringComparer.OrdinalIgnoreCase);

        void Add(Allergen[] allergens, params string[] names)
        {
            foreach (var name in names)
            {
                table[name] = allergens;
            }
        }

        // Generic rules first; the maintainer-approved combined rules below override overlapping labels.
        Add([Allergen.Gluten], "Gluten", "Lepek");
        Add([Allergen.Crustaceans], "Crustaceans", "Krebstiere");
        Add([Allergen.Eggs], "Eggs", "Vejce", "Eier");
        Add([Allergen.Fish], "Fish", "Ryby", "Fisch");
        Add([Allergen.Peanuts], "Peanuts", "Arašídy", "Erdnüsse");
        Add([Allergen.Soy], "Soy", "Sója", "Soja");
        Add([Allergen.Milk], "Milk", "Mléko", "Milch");
        Add([Allergen.TreeNuts], "TreeNuts", "Tree nuts", "Schalenfrüchte");
        Add([Allergen.Celery], "Celery", "Celer", "Sellerie");
        Add([Allergen.Mustard], "Mustard", "Hořčice", "Senf");
        Add([Allergen.Sesame], "Sesame", "Sezam", "Sesam");
        Add([Allergen.Sulphites], "Sulphites", "Siřičitany", "Sulfite");
        Add([Allergen.Lupin], "Lupin", "Vlčí bob", "Lupinen");
        Add([Allergen.Molluscs], "Molluscs", "Měkkýši", "Weichtiere");

        Add([Allergen.Milk], "lactose", "Laktóza", "Laktose");
        Add([Allergen.Gluten], "gluten", "Lepek");
        Add([Allergen.TreeNuts, Allergen.Peanuts], "nuts", "Ořechy", "Nüsse");
        Add([Allergen.Eggs], "eggs", "Vejce", "Eier");
        Add([Allergen.Crustaceans, Allergen.Molluscs], "shellfish", "Korýši", "Schalentiere");
        Add([Allergen.TreeNuts], "treenuts", "Tree nuts", "Skořápkové plody", "Schalenfrüchte");
        Add([Allergen.Soy], "soy", "Sója", "Soja");
        Add([Allergen.Sesame], "sesame", "Sezam", "Sesam");

        return table;
    }
}
