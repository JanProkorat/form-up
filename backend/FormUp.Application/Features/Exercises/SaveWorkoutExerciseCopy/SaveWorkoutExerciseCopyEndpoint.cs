using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.SaveWorkoutExerciseCopy;

/// <summary>
/// Turns an exercise copy held by the caller's workouts into the caller's own private exercise
/// and relinks those workouts to it.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class SaveWorkoutExerciseCopyEndpoint(IMongoContext mongo)
    : Endpoint<SaveWorkoutExerciseCopyRequest, SaveWorkoutExerciseCopyResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/exercises/workout-copies/{CopyId}/save");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Save a workout exercise copy as my exercise";
            s.Description = "Creates a private exercise owned by the caller from a copy their workouts hold, "
                + "relinks every one of the caller's workouts that uses the copy, and removes the copy and its attention note. "
                + "An unknown copy, another trainer's copy, or a copy already saved returns 404.";
            s.Response<SaveWorkoutExerciseCopyResponse>(StatusCodes.Status200OK, "The new exercise and the relinked workouts");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status404NotFound, "Copy not found, or not held by one of the caller's workouts");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SaveWorkoutExerciseCopyRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));

        var holdsCopy = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, scope.UserId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(t => t.ExerciseCopies, c => c.CopyId == req.CopyId);

        var workouts = await mongo.WorkoutTemplates.Find(holdsCopy).ToListAsync(ct);

        if (workouts.Count == 0)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var exercise = BuildExercise(workouts[0].ExerciseCopies.First(c => c.CopyId == req.CopyId), scope.UserId);

        await mongo.Exercises.InsertOneAsync(exercise, cancellationToken: ct);

        var relinked = await mongo.WorkoutTemplates.UpdateManyAsync(
            holdsCopy, BuildRelinkUpdate(req.CopyId, exercise.ExternalId), BuildRowFilterOptions(req.CopyId), ct);

        if (relinked.MatchedCount == 0)
        {
            // The copy vanished between the read and the write; leave no orphan exercise behind.
            await mongo.Exercises.DeleteOneAsync(e => e.ExternalId == exercise.ExternalId, ct);
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(new SaveWorkoutExerciseCopyResponse
        {
            Exercise = ExerciseSummary.FromDocument(exercise, scope),
            WorkoutIds = workouts.Select(w => w.ExternalId).ToList()
        }, ct);
    }

    private static Exercise BuildExercise(WorkoutExerciseCopy copy, Guid trainerId) => new()
    {
        ExternalId = Guid.NewGuid(),
        Name = copy.Name,
        Description = copy.Description,
        MainMuscles = [.. copy.MainMuscles],
        AlsoWorkedMuscles = [.. copy.AlsoWorkedMuscles],
        Equipment = [.. copy.Equipment],
        Category = copy.Category,
        Difficulty = copy.Difficulty,
        InstructionSteps = [.. copy.InstructionSteps],
        VideoUrl = copy.VideoUrl,
        Visibility = ExerciseVisibility.Mine,
        TrainerId = trainerId,
        IsActive = true,
        DateCreated = DateTime.UtcNow,
        Version = 1
    };

    // Swaps the copy id on every matching row, drops the copy and its note, and bumps the version
    // so an open editor gets a conflict instead of overwriting the relink.
    private static UpdateDefinition<WorkoutTemplate> BuildRelinkUpdate(Guid copyId, Guid exerciseId) =>
        Builders<WorkoutTemplate>.Update
            .Set("defaultExercises.$[row].exerciseExternalId", exerciseId)
            .PullFilter(t => t.ExerciseCopies, c => c.CopyId == copyId)
            .PullFilter(t => t.Attention, note => note.CopyId == copyId)
            .Set(t => t.UpdatedAt, DateTime.UtcNow)
            .Inc(t => t.Version, 1);

    private static UpdateOptions BuildRowFilterOptions(Guid copyId) => new()
    {
        ArrayFilters =
        [
            new BsonDocumentArrayFilterDefinition<BsonDocument>(new BsonDocument(
                "row.exerciseExternalId",
                new BsonBinaryData(copyId, GuidRepresentation.Standard)))
        ]
    };
}
