using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FormUp.Application.Domain.Documents;

/// <summary>
/// A single meal within a plan day (e.g. Breakfast, Lunch).
/// </summary>
public class PlanMeal
{
    /// <summary>
    /// Unique identifier for this meal within the plan.
    /// </summary>
    [BsonElement("mealId")]
    public Guid MealId { get; set; }

    /// <summary>
    /// Kind of meal (Breakfast, Lunch, Dinner, etc.).
    /// </summary>
    [BsonElement("kind")]
    [BsonRepresentation(BsonType.String)]
    public MealKind Kind { get; set; }

    /// <summary>
    /// Display order within the day (1-based).
    /// </summary>
    [BsonElement("order")]
    public int Order { get; set; }

    /// <summary>
    /// Optional custom name that makes a separate row of the same <see cref="Kind"/>. Null means the plain kind row.
    /// </summary>
    [BsonElement("name")]
    [BsonIgnoreIfNull]
    public string? Name { get; set; }

    /// <summary>
    /// Suggested time for the meal (e.g. "08:00").
    /// </summary>
    [BsonElement("time")]
    public string? Time { get; set; }

    /// <summary>
    /// Foods included in this meal.
    /// </summary>
    [BsonElement("foods")]
    public List<MealFood> Foods { get; set; } = [];

    /// <summary>
    /// Recipes included in this meal.
    /// </summary>
    [BsonElement("recipes")]
    public List<MealRecipe> Recipes { get; set; } = [];

    /// <summary>
    /// Optional note for this meal.
    /// </summary>
    [BsonElement("note")]
    [BsonIgnoreIfNull]
    public string? Note { get; set; }

    /// <summary>
    /// The plan <c>Version</c> at which this meal was last added or changed in content or position.
    /// Null means never edited since the marker existed, which offline sync treats as "no conflict".
    /// </summary>
    [BsonElement("changedAtPlanVersion")]
    [BsonIgnoreIfNull]
    public int? ChangedAtPlanVersion { get; set; }

    /// <summary>
    /// Computed totals for this meal.
    /// </summary>
    [BsonElement("mealTotals")]
    public NutrientTotals? MealTotals { get; set; }

    /// <summary>
    /// Trims a requested meal name; blank becomes null.
    /// </summary>
    /// <param name="name">Raw name from a request.</param>
    public static string? NormalizeName(string? name) =>
        string.IsNullOrWhiteSpace(name) ? null : name.Trim();
}
