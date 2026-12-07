using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.UpdateExercise;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Endpoints.Exercises;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// A session that keeps changing while the owner's resolution rewrites it stops the exercise change.
/// A mocked collection is used because a real one cannot be made to lose the race on demand.
/// </summary>
public class ExerciseSessionConflictTests
{
    private readonly Guid _trainerId = Guid.NewGuid();

    private static IAsyncCursor<T> CursorOf<T>(params T[] items)
    {
        var cursor = Substitute.For<IAsyncCursor<T>>();
        var moved = false;
        cursor.Current.Returns(items);
        cursor.MoveNextAsync(Arg.Any<CancellationToken>()).Returns(_ =>
        {
            var hasItems = !moved && items.Length > 0;
            moved = true;
            return hasItems;
        });
        return cursor;
    }

    [Fact]
    public async Task RemoveFromWorkouts_SessionKeepsChanging_Returns409AndDoesNotWriteTheExercise()
    {
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId, visibility: ExerciseVisibility.Shared, trainerId: _trainerId);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        SessionTemplate NewSession() => new()
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = _trainerId,
            Name = "Own public",
            Visibility = LibraryVisibility.Public,
            StandaloneExercises = [new SessionExercise { ExerciseExternalId = exerciseId, Order = 1 }],
        };

        var usage = new OwnSessionUsage(Guid.NewGuid(), "Own public", true);
        var sessions = Substitute.For<IMongoCollection<SessionTemplate>>();
        sessions.FindAsync(
                Arg.Any<FilterDefinition<SessionTemplate>>(),
                Arg.Any<FindOptions<SessionTemplate, OwnSessionUsage>>(),
                Arg.Any<CancellationToken>())
            .Returns(_ => CursorOf(usage));
        sessions.FindAsync(
                Arg.Any<FilterDefinition<SessionTemplate>>(),
                Arg.Any<FindOptions<SessionTemplate, SessionTemplate>>(),
                Arg.Any<CancellationToken>())
            .Returns(_ => CursorOf(NewSession()));
        sessions.ReplaceOneAsync(
                Arg.Any<FilterDefinition<SessionTemplate>>(),
                Arg.Any<SessionTemplate>(),
                Arg.Any<ReplaceOptions>(),
                Arg.Any<CancellationToken>())
            .Returns(new ReplaceOneResult.Acknowledged(0, 0, null));
        mongo.SessionTemplates.Returns(sessions);

        using var responseBody = new MemoryStream();
        var copiers = ExerciseTestHelpers.NewCopiers(mongo);
        var ep = Factory.Create<UpdateExerciseEndpoint>(
            ctx =>
            {
                ctx.Request.HttpContext.User = new ClaimsPrincipal(
                    new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
                ctx.Request.HttpContext.Response.Body = responseBody;
            },
            mongo, ExerciseTestHelpers.CreateBlobStorage(), copiers.Workouts, copiers.Sessions);

        await ep.HandleAsync(new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Renamed",
            MainMuscles = [MuscleGroup.Chest],
            Equipment = [ExerciseEquipment.Barbell],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Intermediate,
            Version = 1,
            Visibility = ExerciseVisibility.Mine,
            PublicWorkoutResolution = PublicWorkoutResolution.RemoveFromWorkouts,
        }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);
        responseBody.Position = 0;
        (await JsonDocument.ParseAsync(responseBody, cancellationToken: TestContext.Current.CancellationToken))
            .RootElement.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateVersionConflict);
        await sessions.Received(3).ReplaceOneAsync(
            Arg.Any<FilterDefinition<SessionTemplate>>(),
            Arg.Any<SessionTemplate>(),
            Arg.Any<ReplaceOptions>(),
            Arg.Any<CancellationToken>());
        await mongo.Exercises.DidNotReceive().UpdateOneAsync(
            Arg.Any<FilterDefinition<Exercise>>(),
            Arg.Any<UpdateDefinition<Exercise>>(),
            Arg.Any<UpdateOptions>(),
            Arg.Any<CancellationToken>());
    }
}
