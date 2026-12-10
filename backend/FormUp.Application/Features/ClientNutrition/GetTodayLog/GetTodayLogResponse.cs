using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.ClientNutrition.GetTodayLog;

/// <summary>
/// Response model for the client's meal log for today.
/// </summary>
public class GetTodayLogResponse
{
    /// <summary>
    /// Meals eaten today.
    /// </summary>
    public List<TodayMealLogDto> MealsEaten { get; set; } = [];

    /// <summary>
    /// Foods eaten outside the plan today, oldest first. Already included in <see cref="TotalConsumed"/>.
    /// </summary>
    public List<TodayOffPlanFoodDto> OffPlanFoods { get; set; } = [];

    /// <summary>
    /// Total nutrients consumed across all meals and off-plan foods today.
    /// </summary>
    public NutrientTotals TotalConsumed { get; set; } = new();

    /// <summary>
    /// Remaining nutrients to reach the daily target.
    /// Null if the active plan has no global settings.
    /// </summary>
    public NutrientTotals? Remaining { get; set; }
}

/// <summary>
/// DTO representing a single logged meal with computed nutrient totals.
/// </summary>
public class TodayMealLogDto
{
    /// <summary>
    /// Identifier of the meal that was eaten.
    /// </summary>
    public Guid MealId { get; set; }

    /// <summary>
    /// Display name of the meal (resolved from the plan).
    /// </summary>
    public string MealName { get; set; } = string.Empty;

    /// <summary>
    /// When the meal was eaten. Null for photo/note-only log entries and for partly eaten meals:
    /// it is set only while every item of the meal is eaten.
    /// </summary>
    public DateTime? EatenAt { get; set; }

    /// <summary>
    /// How much of the meal is eaten: none, some items, or every item.
    /// </summary>
    public MealEatenState EatenState { get; set; }

    /// <summary>
    /// Ids of the meal's foods and recipes that are eaten.
    /// </summary>
    public List<Guid> EatenItemIds { get; set; } = [];

    /// <summary>
    /// Computed nutrient totals for this logged meal; for a partly eaten meal, only its eaten items.
    /// </summary>
    public NutrientTotals Totals { get; set; } = new();

    /// <summary>
    /// Photos attached to this meal log entry.
    /// Empty list when the client logged without photos.
    /// </summary>
    public List<MealPhotoDto> Photos { get; set; } = [];

    /// <summary>
    /// Optional free-text note the client attached when logging the meal.
    /// Null when no note was provided.
    /// </summary>
    public string? Note { get; set; }
}

/// <summary>
/// DTO for one off-plan food entry with its snapshotted macros.
/// </summary>
public class TodayOffPlanFoodDto
{
    /// <summary>Identifier of the entry — pass to the remove endpoint.</summary>
    public Guid EntryId { get; set; }

    /// <summary>The food's ExternalId.</summary>
    public Guid FoodExternalId { get; set; }

    /// <summary>Food name.</summary>
    public string FoodName { get; set; } = string.Empty;

    /// <summary>Amount eaten in grams.</summary>
    public decimal AmountGrams { get; set; }

    /// <summary>Kilocalories for the eaten amount.</summary>
    public decimal Kcal { get; set; }

    /// <summary>Protein in grams.</summary>
    public decimal Protein { get; set; }

    /// <summary>Carbohydrates in grams.</summary>
    public decimal Carbs { get; set; }

    /// <summary>Fat in grams.</summary>
    public decimal Fat { get; set; }

    /// <summary>Fiber in grams.</summary>
    public decimal Fiber { get; set; }

    /// <summary>UTC time the entry was added.</summary>
    public DateTime LoggedAt { get; set; }

    /// <summary>The plan meal the food is linked to, or null when unlinked (including older entries).</summary>
    public Guid? MealId { get; set; }

    /// <summary>Maps the stored entry to the DTO.</summary>
    public static TodayOffPlanFoodDto FromDocument(OffPlanFoodEntry entry) => new()
    {
        EntryId = entry.EntryId,
        FoodExternalId = entry.FoodExternalId,
        FoodName = entry.FoodName,
        AmountGrams = entry.AmountGrams,
        Kcal = entry.Kcal,
        Protein = entry.Protein,
        Carbs = entry.Carbs,
        Fat = entry.Fat,
        Fiber = entry.Fiber,
        LoggedAt = entry.LoggedAt,
        MealId = entry.MealId,
    };
}

/// <summary>
/// DTO for a single photo reference on a meal log entry.
/// </summary>
public class MealPhotoDto
{
    /// <summary>
    /// Canonical, permanent blob storage identity for the photo. NOT directly fetchable — the
    /// bucket carries no public-read grant for this prefix. This is the write-path identity key,
    /// safe to echo back unchanged on a subsequent SaveMealPhotos call. Never render this as an
    /// <c>&lt;img&gt;</c>/<c>Image</c> source; use <see cref="DisplayUrl"/> instead.
    /// </summary>
    public string BlobUrl { get; set; } = string.Empty;

    /// <summary>
    /// Short-lived pre-signed GET URL for actually fetching the photo bytes. Expires after
    /// <c>MinIO:ReadUrlExpiryMinutes</c> (default 15 minutes) — presentation-only, re-fetch
    /// rather than persisting, caching, or echoing it back on a write. Never conflate this with
    /// <see cref="BlobUrl"/>: submitting this value back to SaveMealPhotos would permanently
    /// store an expiring signature (F9 follow-up).
    /// </summary>
    public string DisplayUrl { get; set; } = string.Empty;

    /// <summary>
    /// UTC timestamp when the photo was uploaded.
    /// </summary>
    public DateTime UploadedAt { get; set; }

    /// <summary>
    /// Optional per-photo caption set by the client when saving photos.
    /// Null when no caption was provided for this photo.
    /// </summary>
    public string? Note { get; set; }
}
