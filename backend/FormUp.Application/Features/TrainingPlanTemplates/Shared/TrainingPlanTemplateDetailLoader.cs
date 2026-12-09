using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Builds a <see cref="TrainingPlanTemplateDetailDto"/> including the values that need a
/// database read beyond the template itself (client count, exercise body parts).
/// </summary>
public static class TrainingPlanTemplateDetailLoader
{
    /// <summary>
    /// Loads the caller's client count for the template and the main muscles of every exercise
    /// in its week tree, then maps the document to the detail DTO.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="template">The template document to map.</param>
    /// <param name="callerId">Id of the authenticated caller.</param>
    /// <param name="ct">Cancellation token.</param>
    public static async Task<TrainingPlanTemplateDetailDto> LoadAsync(
        IMongoContext mongo, TrainingPlanTemplate template, Guid callerId, CancellationToken ct)
    {
        var usage = await TrainingPlanTemplateUsage.LoadCallerUsageAsync(mongo, callerId, template.ExternalId, ct);
        var bodyParts = await LoadExerciseBodyPartsAsync(mongo, template, ct);

        return TrainingPlanTemplateDetailDto.FromDocument(
            template, callerId, usage.GetValueOrDefault(template.ExternalId), bodyParts);
    }

    private static async Task<Dictionary<Guid, List<MuscleGroup>>> LoadExerciseBodyPartsAsync(
        IMongoContext mongo, TrainingPlanTemplate template, CancellationToken ct)
    {
        var exerciseIds = template.Weeks
            .SelectMany(week => week.Days)
            .SelectMany(day => day.Sessions)
            .SelectMany(session => session.AllExercises)
            .Select(exercise => exercise.ExerciseExternalId)
            .Distinct()
            .ToList();

        if (exerciseIds.Count == 0)
        {
            return [];
        }

        var exercises = await mongo.Exercises
            .Find(Builders<Exercise>.Filter.In(exercise => exercise.ExternalId, exerciseIds))
            .Project(exercise => new { exercise.ExternalId, exercise.MainMuscles })
            .ToListAsync(ct);

        return exercises.ToDictionary(exercise => exercise.ExternalId, exercise => exercise.MainMuscles);
    }
}
