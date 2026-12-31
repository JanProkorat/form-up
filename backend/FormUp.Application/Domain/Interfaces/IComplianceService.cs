using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// Service for calculating nutrition plan compliance metrics.
/// </summary>
public interface IComplianceService
{
    /// <summary>
    /// Calculates the compliance score for a client over a date range.
    /// Compliance = (meals logged / meals planned) * 100.
    /// </summary>
    /// <param name="clientId">The client's ApplicationUser.Id.</param>
    /// <param name="from">Start date (inclusive).</param>
    /// <param name="to">End date (inclusive).</param>
    /// <param name="ct">Cancellation token.</param>
    /// <param name="planAuthorUserId">
    /// When set, only plans written by this professional (<c>ApplicationUser.Id</c>) count — used by
    /// professional-facing callers. Null (client self-views) reads the client's plans across all coaches.
    /// </param>
    /// <returns>Compliance result with score and details.</returns>
    Task<ComplianceResult> CalculateComplianceAsync(
        Guid clientId, DateTime from, DateTime to, CancellationToken ct, Guid? planAuthorUserId = null);

    /// <summary>
    /// Scores one nutrition plan, whatever its status, from its start date through
    /// <paramref name="lastDay"/> using only its own meals and logs.
    /// </summary>
    /// <param name="plan">The plan to score.</param>
    /// <param name="lastDay">Last day scored (inclusive).</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>Planned meal count and eaten share; both zero when the plan has no start date.</returns>
    Task<PlanMealCompliance> CalculatePlanMealComplianceAsync(NutritionPlan plan, DateTime lastDay, CancellationToken ct);

    /// <summary>
    /// Calculates the current streak of consecutive compliant days for both nutrition and training plans.
    /// Equivalent to calling <see cref="CalculateStreakAsync(Guid, ComplianceDiscipline, CancellationToken, Guid?)"/>
    /// with <see cref="ComplianceDiscipline.Both"/>.
    /// </summary>
    /// <param name="clientId">The client's ApplicationUser.Id.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <returns>Number of consecutive compliant days.</returns>
    Task<int> CalculateStreakAsync(Guid clientId, CancellationToken ct);

    /// <summary>
    /// Calculates the current streak of consecutive compliant days, restricted to the
    /// plan types indicated by <paramref name="discipline"/>.
    /// </summary>
    /// <param name="clientId">The client's ApplicationUser.Id.</param>
    /// <param name="discipline">Which plan types to include in the streak calculation.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <param name="planAuthorUserId">
    /// When set, only plans written by this professional count; null reads all coaches' plans.
    /// </param>
    /// <returns>Number of consecutive compliant days.</returns>
    Task<int> CalculateStreakAsync(
        Guid clientId, ComplianceDiscipline discipline, CancellationToken ct, Guid? planAuthorUserId = null);

    /// <summary>
    /// Calculates the current streak of consecutive compliant days for both nutrition and
    /// training plans, anchored on a caller-supplied "today" instead of
    /// <see cref="DateTime.UtcNow"/> (#935). Callers that have already resolved the client's
    /// local calendar day (see <c>ClientLocalDateResolver</c>) pass it here so the streak walk
    /// starts from the client's local "today" rather than the server's UTC day — a completion
    /// recorded in the two-hour skew window near local midnight must extend the streak for the
    /// local day the Today card is showing, not the previous UTC day.
    /// </summary>
    /// <param name="clientId">The client's ApplicationUser.Id.</param>
    /// <param name="today">The client's resolved local calendar date to anchor the walk-back on.</param>
    /// <param name="ct">Cancellation token.</param>
    /// <param name="planAuthorUserId">When set, only plans written by this professional count; null reads all coaches' plans.</param>
    /// <returns>Number of consecutive compliant days.</returns>
    Task<int> CalculateStreakAsync(
        Guid clientId, DateOnly today, CancellationToken ct, Guid? planAuthorUserId = null);

    /// <summary>
    /// Calculates average daily macros consumed over a date range.
    /// </summary>
    /// <param name="clientId">The client's ApplicationUser.Id.</param>
    /// <param name="from">Start date (inclusive).</param>
    /// <param name="to">End date (inclusive).</param>
    /// <param name="ct">Cancellation token.</param>
    /// <param name="historyWindow">A coach's view of the client's history: logs from before the link are left out unless
    /// shared. Null for the client's own reads, which see everything.</param>
    /// <param name="planAuthorUserId">The coach whose own plans stay visible whatever the window says.</param>
    /// <returns>Average daily nutrient totals.</returns>
    Task<NutrientTotals> CalculateAverageMacrosAsync(
        Guid clientId, DateTime from, DateTime to, CancellationToken ct,
        ClientHistoryWindow? historyWindow = null, Guid? planAuthorUserId = null);
}

/// <summary>
/// Result of a compliance calculation.
/// </summary>
public class ComplianceResult
{
    /// <summary>
    /// Combined compliance percentage (0-100), weighted by plan presence.
    /// When both nutrition and training plans are active:
    ///   (mealsPlanned * nutritionPercent + trainingsPlanned * trainingPercent) / (mealsPlanned + trainingsPlanned).
    /// When only one plan type is active, equals that plan's individual percentage.
    /// </summary>
    public decimal CompliancePercent { get; set; }

    /// <summary>
    /// Total number of meals planned in the date range.
    /// </summary>
    public int MealsPlanned { get; set; }

    /// <summary>
    /// Number of fully eaten meals in the date range. A partly eaten meal is not counted here.
    /// </summary>
    public int MealsLogged { get; set; }

    /// <summary>
    /// Number of partly eaten meals (some, not all, current items eaten) in the date range.
    /// </summary>
    public int MealsPartlyEaten { get; set; }

    /// <summary>
    /// Sum of the eaten share of every logged meal in the date range (a partly eaten meal adds
    /// eaten items over current items). The nutrition percent is this over <see cref="MealsPlanned"/>.
    /// </summary>
    public decimal MealsEatenShare { get; set; }

    /// <summary>
    /// Nutrition-only compliance percentage (0-100).
    /// </summary>
    public decimal NutritionCompliancePercent { get; set; }

    /// <summary>
    /// Total number of training sessions planned in the date range.
    /// A "planned" session is one in a published week that falls on a day within [from, to].
    /// </summary>
    public int TrainingsPlanned { get; set; }

    /// <summary>
    /// Number of planned sessions where every exercise in the session has a completion record for that day.
    /// </summary>
    public int TrainingsCompleted { get; set; }

    /// <summary>
    /// Training-only compliance percentage (0-100).
    /// </summary>
    public decimal TrainingCompliancePercent { get; set; }
}
