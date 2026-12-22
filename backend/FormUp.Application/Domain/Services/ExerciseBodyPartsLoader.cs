using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Looks up the main muscles of the catalog exercises used in a training plan or template.
/// </summary>
public static class ExerciseBodyPartsLoader
{
    /// <summary>
    /// Returns the main muscles of every exercise in <paramref name="days"/>, keyed by the
    /// exercise's public id. Runs no query when there are no exercises.
    /// </summary>
    public static async Task<Dictionary<Guid, List<MuscleGroup>>> LoadAsync(
        IMongoContext mongo, IEnumerable<TrainingDay> days, CancellationToken ct)
    {
        var exerciseIds = days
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
