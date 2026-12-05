using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using MongoDB.Driver;

namespace FormUp.Application.Infrastructure.Data.MongoDb;

/// <summary>
/// Concrete MongoDB context providing typed collection accessors.
/// </summary>
public class MongoContext : IMongoContext
{
    /// <summary>
    /// Initializes a new instance of <see cref="MongoContext"/>.
    /// </summary>
    /// <param name="database">The MongoDB database instance from DI.</param>
    public MongoContext(IMongoDatabase database)
    {
        Foods = database.GetCollection<Food>(MongoCollections.Foods);
        NutritionPlans = database.GetCollection<NutritionPlan>(MongoCollections.NutritionPlans);
        MealLogs = database.GetCollection<MealLog>(MongoCollections.MealLogs);
        Recipes = database.GetCollection<Recipe>(MongoCollections.Recipes);
        Exercises = database.GetCollection<Exercise>(MongoCollections.Exercises);
        TrainingPlans = database.GetCollection<TrainingPlan>(MongoCollections.TrainingPlans);
        PersonalRecords = database.GetCollection<PersonalRecord>(MongoCollections.PersonalRecords);
        DayLogs = database.GetCollection<DayLog>(MongoCollections.DayLogs);
        WorkoutTemplates = database.GetCollection<WorkoutTemplate>(MongoCollections.WorkoutTemplates);
        SessionLocks = database.GetCollection<SessionLock>(MongoCollections.SessionLocks);
        SessionLogs = database.GetCollection<SessionLog>(MongoCollections.SessionLogs);
        TrainerNotes = database.GetCollection<TrainerNote>(MongoCollections.TrainerNotes);
        SessionTemplates = database.GetCollection<SessionTemplate>(MongoCollections.SessionTemplates);
        SessionExecutions = database.GetCollection<SessionExecution>(MongoCollections.SessionExecutions);
        MealTemplates = database.GetCollection<MealTemplate>(MongoCollections.MealTemplates);
        NutritionPlanTemplates = database.GetCollection<NutritionPlanTemplate>(MongoCollections.NutritionPlanTemplates);
        TrainingPlanTemplates = database.GetCollection<TrainingPlanTemplate>(MongoCollections.TrainingPlanTemplates);
        FoodTags = database.GetCollection<FoodTag>(MongoCollections.FoodTags);
        FoodTagAssignments = database.GetCollection<FoodTagAssignment>(MongoCollections.FoodTagAssignments);
        RecipeTagAssignments = database.GetCollection<RecipeTagAssignment>(MongoCollections.RecipeTagAssignments);
        TrainingTags = database.GetCollection<TrainingTag>(MongoCollections.TrainingTags);
        TrainingTagAssignments = database.GetCollection<TrainingTagAssignment>(MongoCollections.TrainingTagAssignments);
        WorkoutTagAssignments = database.GetCollection<WorkoutTagAssignment>(MongoCollections.WorkoutTagAssignments);
        ShoppingListTicks = database.GetCollection<ShoppingListTick>(MongoCollections.ShoppingListTicks);
        ProcessedClientRequests = database.GetCollection<ProcessedClientRequest>(MongoCollections.ProcessedClientRequests);
        OfflineSyncConflicts = database.GetCollection<OfflineSyncConflict>(MongoCollections.OfflineSyncConflicts);
    }

    /// <inheritdoc />
    public IMongoCollection<Food> Foods { get; }

    /// <inheritdoc />
    public IMongoCollection<NutritionPlan> NutritionPlans { get; }

    /// <inheritdoc />
    public IMongoCollection<MealLog> MealLogs { get; }

    /// <inheritdoc />
    public IMongoCollection<Recipe> Recipes { get; }

    /// <inheritdoc />
    public IMongoCollection<Exercise> Exercises { get; }

    /// <inheritdoc />
    public IMongoCollection<TrainingPlan> TrainingPlans { get; }

    /// <inheritdoc />
    public IMongoCollection<PersonalRecord> PersonalRecords { get; }

    /// <inheritdoc />
    public IMongoCollection<DayLog> DayLogs { get; }

    /// <inheritdoc />
    public IMongoCollection<WorkoutTemplate> WorkoutTemplates { get; }

    /// <inheritdoc />
    public IMongoCollection<SessionLock> SessionLocks { get; }

    /// <inheritdoc />
    public IMongoCollection<SessionLog> SessionLogs { get; }

    /// <inheritdoc />
    public IMongoCollection<TrainerNote> TrainerNotes { get; }

    /// <inheritdoc />
    public IMongoCollection<SessionTemplate> SessionTemplates { get; }

    /// <inheritdoc />
    public IMongoCollection<SessionExecution> SessionExecutions { get; }

    /// <inheritdoc />
    public IMongoCollection<MealTemplate> MealTemplates { get; }

    /// <inheritdoc />
    public IMongoCollection<NutritionPlanTemplate> NutritionPlanTemplates { get; }

    /// <inheritdoc />
    public IMongoCollection<TrainingPlanTemplate> TrainingPlanTemplates { get; }

    /// <inheritdoc />
    public IMongoCollection<FoodTag> FoodTags { get; }

    /// <inheritdoc />
    public IMongoCollection<FoodTagAssignment> FoodTagAssignments { get; }

    /// <inheritdoc />
    public IMongoCollection<RecipeTagAssignment> RecipeTagAssignments { get; }

    /// <inheritdoc />
    public IMongoCollection<TrainingTag> TrainingTags { get; }

    /// <inheritdoc />
    public IMongoCollection<TrainingTagAssignment> TrainingTagAssignments { get; }

    /// <inheritdoc />
    public IMongoCollection<WorkoutTagAssignment> WorkoutTagAssignments { get; }

    /// <inheritdoc />
    public IMongoCollection<ShoppingListTick> ShoppingListTicks { get; }

    /// <inheritdoc />
    public IMongoCollection<ProcessedClientRequest> ProcessedClientRequests { get; }

    /// <inheritdoc />
    public IMongoCollection<OfflineSyncConflict> OfflineSyncConflicts { get; }
}
