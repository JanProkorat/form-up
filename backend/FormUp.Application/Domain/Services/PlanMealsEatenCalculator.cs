using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Share of planned meals a client ate over a date window, for the plan list and the plan summary.
/// A partly eaten meal counts by its eaten share.
/// </summary>
public static class PlanMealsEatenCalculator
{
    /// <summary>
    /// Loads the client's meal logs over the widest window and merges them into one state per plan meal per day.
    /// </summary>
    public static async Task<List<MergedMealLog>> LoadMergedAsync(
        IMongoContext mongo,
        Guid clientId,
        IReadOnlyCollection<(NutritionPlan Plan, (DateTime Start, DateTime End) Window)> windowedPlans,
        CancellationToken ct)
    {
        var earliestStart = windowedPlans.Min(entry => entry.Window.Start);
        var latestEnd = windowedPlans.Max(entry => entry.Window.End);
        var planIds = windowedPlans.Select(entry => entry.Plan.ExternalId).ToList();

        // Rows are selected by LogDate (EatenAt for legacy rows): a partly eaten row has no EatenAt.
        var filter = MealLogDayFilter.BuildClientRange(
            clientId,
            planIds,
            DateTime.SpecifyKind(earliestStart.Date, DateTimeKind.Utc),
            DateTime.SpecifyKind(latestEnd.Date, DateTimeKind.Utc),
            earliestStart,
            latestEnd.AddDays(1));

        using var cursor = await mongo.MealLogs.FindAsync(filter, cancellationToken: ct);
        var plansById = windowedPlans.ToDictionary(entry => entry.Plan.ExternalId, entry => entry.Plan);

        return MealLogMerger.Merge(
            await cursor.ToListAsync(ct),
            (planId, day, mealId) => plansById.TryGetValue(planId, out var plan)
                ? NutritionPlanDayResolver.FindMeal(plan, day, mealId)
                : null);
    }

    /// <summary>
    /// Eaten percent (0-100, whole number) of the meals the plan schedules between two days inclusive.
    /// Null when the plan schedules no meals in that range.
    /// </summary>
    public static int? EatenPercent(NutritionPlan plan, DateTime start, DateTime end, IEnumerable<MergedMealLog> meals)
    {
        var planned = 0;
        for (var day = start.Date; day <= end.Date; day = day.AddDays(1))
        {
            planned += PlannedMealCounter.GetPlannedMealCountForDate(plan, day);
        }

        if (planned == 0)
        {
            return null;
        }

        // A partly eaten meal adds its eaten share instead of a whole meal.
        var logged = meals
            .Where(meal => meal.PlanId == plan.ExternalId
                && meal.DayUtc >= start.Date
                && meal.DayUtc <= end.Date)
            .Sum(meal => meal.Share);

        return Math.Min(100, (int)Math.Round(logged * 100m / planned, MidpointRounding.AwayFromZero));
    }

    /// <summary>
    /// Eaten percent per plan week (1-based) over the window; the last week is cut at the window end.
    /// </summary>
    public static List<(int WeekIndex, int? EatenPercent)> WeeklyEatenPercent(
        NutritionPlan plan, DateTime windowStart, DateTime windowEnd, IReadOnlyCollection<MergedMealLog> meals)
    {
        var series = new List<(int, int?)>();
        var weekIndex = 1;
        for (var weekStart = windowStart.Date; weekStart <= windowEnd.Date; weekStart = weekStart.AddDays(7))
        {
            var weekEnd = weekStart.AddDays(6) < windowEnd.Date ? weekStart.AddDays(6) : windowEnd.Date;
            series.Add((weekIndex++, EatenPercent(plan, weekStart, weekEnd, meals)));
        }

        return series;
    }
}
