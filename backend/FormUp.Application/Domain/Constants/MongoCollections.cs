namespace FormUp.Application.Domain.Constants;

/// <summary>
/// MongoDB collection name constants.
/// </summary>
public static class MongoCollections
{
    /// <summary>
    /// Food items collection.
    /// </summary>
    public const string Foods = "foods";

    /// <summary>
    /// Nutrition plans collection.
    /// </summary>
    public const string NutritionPlans = "nutritionPlans";

    /// <summary>
    /// Meal log entries collection.
    /// </summary>
    public const string MealLogs = "mealLogs";

    /// <summary>
    /// Recipes collection.
    /// </summary>
    public const string Recipes = "recipes";

    /// <summary>
    /// Exercises collection.
    /// </summary>
    public const string Exercises = "exercises";

    /// <summary>
    /// Training plans collection.
    /// </summary>
    public const string TrainingPlans = "trainingPlans";

    /// <summary>
    /// Personal record documents collection.
    /// </summary>
    public const string PersonalRecords = "personalRecords";

    /// <summary>
    /// Day-level diary log entries (photos + note per plan day).
    /// </summary>
    public const string DayLogs = "dayLogs";

    /// <summary>
    /// Reusable workout templates collection (#857) — a single reusable workout per trainer
    /// (formerly the "section template" concept).
    /// </summary>
    public const string WorkoutTemplates = "workoutTemplates";

    /// <summary>
    /// Active session lock documents (Editing or Live state; absence = Stable).
    /// </summary>
    public const string SessionLocks = "sessionLocks";

    /// <summary>
    /// Session log entries — photos and notes attached to a specific training session diary entry.
    /// </summary>
    public const string SessionLogs = "sessionLogs";

    /// <summary>
    /// Trainer notes — private notes written by a trainer about a client.
    /// </summary>
    public const string TrainerNotes = "trainerNotes";

    /// <summary>
    /// Reusable full-session templates collection (#857) — a whole reusable training-session
    /// skeleton (formerly misnamed "workout templates").
    /// </summary>
    public const string SessionTemplates = "sessionTemplates";

    /// <summary>
    /// Session execution documents (#841) — one per (client, session, date), unifying the
    /// legacy <c>workoutLogs</c> and <c>trainingCompletions</c> collections, both dropped
    /// in #847.
    /// </summary>
    public const string SessionExecutions = "sessionExecutions";

    /// <summary>
    /// Reusable meal templates collection (#858 sharing-library foundation).
    /// </summary>
    public const string MealTemplates = "mealTemplates";

    /// <summary>
    /// Reusable nutrition plan templates collection (#858 sharing-library foundation).
    /// </summary>
    public const string NutritionPlanTemplates = "nutritionPlanTemplates";

    /// <summary>
    /// Reusable training plan templates collection (#858 sharing-library foundation).
    /// </summary>
    public const string TrainingPlanTemplates = "trainingPlanTemplates";

    /// <summary>
    /// Coach-private food tags collection (#1120).
    /// </summary>
    public const string FoodTags = "foodTags";

    /// <summary>
    /// Per-owner, per-food tag assignment collection (#1120) — one document per
    /// (ownerUserId, foodExternalId) pair.
    /// </summary>
    public const string FoodTagAssignments = "foodTagAssignments";

    /// <summary>
    /// Per-owner, per-recipe tag assignment collection — one document per
    /// (ownerUserId, recipeExternalId) pair. Reuses the coach's food tags.
    /// </summary>
    public const string RecipeTagAssignments = "recipeTagAssignments";

    /// <summary>
    /// Coach-private training tags collection.
    /// </summary>
    public const string TrainingTags = "trainingTags";

    /// <summary>
    /// Per-owner, per-exercise training tag assignment collection — one document per
    /// (ownerUserId, exerciseExternalId) pair.
    /// </summary>
    public const string TrainingTagAssignments = "trainingTagAssignments";

    /// <summary>
    /// Per-owner, per-workout tag assignment collection — one document per
    /// (ownerUserId, workoutExternalId) pair.
    /// </summary>
    public const string WorkoutTagAssignments = "workoutTagAssignments";

    /// <summary>
    /// Shopping-list tick documents — one per (client, plan, week number, food).
    /// </summary>
    public const string ShoppingListTicks = "shoppingListTicks";

    /// <summary>
    /// Offline-sync dedupe records — one per (client, client request id), expiring after 8 days.
    /// </summary>
    public const string ProcessedClientRequests = "processedClientRequests";

    /// <summary>
    /// Offline-sync conflicts — client actions that collided with a coach's plan change.
    /// </summary>
    public const string OfflineSyncConflicts = "offlineSyncConflicts";
}
