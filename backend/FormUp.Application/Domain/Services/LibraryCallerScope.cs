using System.Security.Claims;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Who is calling a shared library (recipes, foods, exercises): a coach with their own items, or an admin-only
/// account that sees and manages the system items alone. Every system-owner filter and marker lives here.
/// </summary>
/// <param name="UserId">The caller's <c>ApplicationUser.Id</c>.</param>
/// <param name="SystemOnly">True for an Admin who holds no coach role.</param>
public readonly record struct LibraryCallerScope(Guid UserId, bool SystemOnly)
{
    /// <summary>Builds the scope for the authenticated caller.</summary>
    /// <param name="user">The authenticated caller.</param>
    /// <param name="userId">The caller's user id.</param>
    public static LibraryCallerScope From(ClaimsPrincipal user, Guid userId) => new(userId, user.IsAdminOnly());

    /// <summary>The recipe owner the caller acts as: the system account for an admin-only caller, else the caller.</summary>
    public Guid RecipeOwnerId => SystemOnly ? SystemUsers.AdminId : UserId;

    /// <summary>Whether an admin-only caller must not see a recipe with this owner (it is not a system recipe).</summary>
    /// <param name="ownerId">The recipe's owner.</param>
    public bool HidesRecipe(Guid ownerId) => SystemOnly && ownerId != SystemUsers.AdminId;

    /// <summary>
    /// Whether the caller must not see a food: an admin-only caller sees system foods alone, and nobody manages
    /// a client-owned food through the library.
    /// </summary>
    /// <param name="food">The food.</param>
    public bool HidesFood(Food food) =>
        food.Visibility == FoodVisibility.ClientOwned || (SystemOnly && food.NutritionistId is not null);

    /// <summary>
    /// Whether the caller owns a food: an admin-only caller owns the owner-less system foods; a client-owned
    /// food is never owned through the library.
    /// </summary>
    /// <param name="food">The food.</param>
    public bool OwnsFood(Food food) =>
        food.Visibility != FoodVisibility.ClientOwned
        && (SystemOnly ? food.NutritionistId is null : food.NutritionistId == UserId);

    /// <summary>Matches the foods the caller owns: the owner-less system foods for an admin-only caller.</summary>
    public FilterDefinition<Food> FoodOwnerFilter() =>
        Builders<Food>.Filter.Eq(f => f.NutritionistId, SystemOnly ? null : UserId);

    /// <summary>
    /// Whether the caller must not see this exercise: an admin-only caller sees system exercises alone, a coach
    /// does not see another coach's private (Mine) exercise.
    /// </summary>
    /// <param name="exercise">The exercise.</param>
    public bool HidesExercise(Exercise exercise) => SystemOnly
        ? exercise.Visibility != ExerciseVisibility.System
        : exercise.Visibility == ExerciseVisibility.Mine && exercise.TrainerId != UserId;

    /// <summary>Whether the caller owns the exercise: an admin-only caller owns the system exercises.</summary>
    /// <param name="exercise">The exercise.</param>
    public bool OwnsExercise(Exercise exercise) => SystemOnly
        ? exercise.Visibility == ExerciseVisibility.System
        : exercise.Visibility != ExerciseVisibility.System && exercise.TrainerId == UserId;

    /// <summary>Matches only system recipes for an admin-only caller, everything otherwise.</summary>
    public FilterDefinition<Recipe> RecipeFilter() =>
        SystemOnly ? Builders<Recipe>.Filter.Eq(r => r.NutritionistId, SystemUsers.AdminId) : Builders<Recipe>.Filter.Empty;

    /// <summary>
    /// Matches only system foods for an admin-only caller, everything otherwise; client-owned foods never match.
    /// </summary>
    public FilterDefinition<Food> FoodFilter()
    {
        var filter = Builders<Food>.Filter;
        var notClientOwned = filter.Ne(f => f.Visibility, FoodVisibility.ClientOwned);

        return SystemOnly ? filter.Eq(f => f.NutritionistId, null) & notClientOwned : notClientOwned;
    }

    /// <summary>
    /// Matches the exercises the caller may read: system exercises alone for an admin-only caller; system, own and
    /// other coaches' shared exercises otherwise.
    /// </summary>
    public FilterDefinition<Exercise> ExerciseFilter()
    {
        var filter = Builders<Exercise>.Filter;
        var system = filter.Eq(e => e.Visibility, ExerciseVisibility.System);

        return SystemOnly
            ? system
            : filter.Or(system, filter.Eq(e => e.TrainerId, UserId), filter.Eq(e => e.Visibility, ExerciseVisibility.Shared));
    }
}
