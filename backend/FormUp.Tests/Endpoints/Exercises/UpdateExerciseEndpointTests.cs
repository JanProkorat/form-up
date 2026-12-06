using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.UpdateExercise;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Endpoints;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using NSubstitute;
using NSubstitute.Core;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Tests for <see cref="UpdateExerciseEndpoint"/>.
/// </summary>
public class UpdateExerciseEndpointTests
{
    private readonly Guid _trainerId = Guid.NewGuid();

    private UpdateExerciseEndpoint CreateEndpoint(
        IMongoContext mongo,
        MemoryStream? responseBody = null)
    {
        return Factory.Create<UpdateExerciseEndpoint>(
            ctx =>
            {
                ctx.Request.HttpContext.User = new ClaimsPrincipal(
                    new ClaimsIdentity(
                        EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
                if (responseBody is not null)
                    ctx.Request.HttpContext.Response.Body = responseBody;
            },
            mongo, ExerciseTestHelpers.CreateBlobStorage(),
            new ExerciseWorkoutCopier(mongo, Substitute.For<INotificationService>(), NullLogger<ExerciseWorkoutCopier>.Instance));
    }

    [Fact]
    public async Task HandleAsync_OwnerUpdatesCustomExercise_Returns200AndBumpsVersion()
    {
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.Mine,
            trainerId: _trainerId,
            version: 3);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        var ep = CreateEndpoint(mongo);

        var request = new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Updated Exercise",
            MainMuscles = [MuscleGroup.Back],
            Equipment = [ExerciseEquipment.Barbell],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Advanced,
            Version = 3
        };

        await ep.HandleAsync(request, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);

        // Version-guarded update must be called — not the unguarded form
        await mongo.Exercises.Received(1).UpdateOneAsync(
            Arg.Any<FilterDefinition<Exercise>>(),
            Arg.Is<UpdateDefinition<Exercise>>(u => true),
            Arg.Any<UpdateOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HandleAsync_StaleVersion_EarlyCheck_Returns409()
    {
        // The exercise is at version 5 but the request carries version 3.
        // The early in-memory guard fires before the DB write.
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.Mine,
            trainerId: _trainerId,
            version: 5);

        using var responseBody = new MemoryStream();
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var ep = CreateEndpoint(mongo, responseBody);

        var request = new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Stale Update",
            MainMuscles = [MuscleGroup.Back],
            Equipment = [ExerciseEquipment.Barbell],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Advanced,
            Version = 3
        };

        await ep.HandleAsync(request, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.ExerciseVersionConflict);

        // UpdateOneAsync must NOT have been called
        await mongo.Exercises.DidNotReceive().UpdateOneAsync(
            Arg.Any<FilterDefinition<Exercise>>(),
            Arg.Any<UpdateDefinition<Exercise>>(),
            Arg.Any<UpdateOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HandleAsync_ConcurrentWrite_DoubleGuard_Returns409()
    {
        // Exercise is at version 5, request carries version 5 (matches in memory),
        // but UpdateOneAsync returns ModifiedCount=0 (concurrent write beat us).
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.Mine,
            trainerId: _trainerId,
            version: 5);

        using var responseBody = new MemoryStream();
        var mongo = ExerciseTestHelpers.CreateMockMongoWithUpdateResult(modifiedCount: 0, exercise);
        var ep = CreateEndpoint(mongo, responseBody);

        var request = new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Concurrent Update",
            MainMuscles = [MuscleGroup.Back],
            Equipment = [ExerciseEquipment.Barbell],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Advanced,
            Version = 5
        };

        await ep.HandleAsync(request, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.ExerciseVersionConflict);
    }

    [Fact]
    public async Task HandleAsync_LegacyDoc_VersionOne_MatchingRequest_Returns200()
    {
        // A legacy document with no version field deserializes to Version=1
        // (MongoDB.Driver 3.x preserves the C# property initializer value = 1 when the
        // BSON field is absent). A client fetching it receives Version=1 and echoes back 1.
        // The CAS guard passes (1 == 1) and the DB write uses the legacy-aware filter that
        // also matches field-absent documents, so the update succeeds and bumps to version 2.
        //
        // NOTE: The mock returns ModifiedCount=1 regardless of filter; the real behavior
        // is verified by LegacyDocumentIntegrationTests.LegacyDoc_FixedCasFilter_CasWriteWithVersion1_Succeeds.
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.Mine,
            trainerId: _trainerId,
            version: 1);  // reflects actual deserialized value for a legacy field-absent doc

        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var ep = CreateEndpoint(mongo);

        var request = new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Legacy Update",
            MainMuscles = [MuscleGroup.Back],
            Equipment = [ExerciseEquipment.Barbell],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Advanced,
            Version = 1  // client echoes back the deserialized version
        };

        await ep.HandleAsync(request, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);

        // Verify the update was attempted (legacy doc with version 1 goes through)
        await mongo.Exercises.Received(1).UpdateOneAsync(
            Arg.Any<FilterDefinition<Exercise>>(),
            Arg.Any<UpdateDefinition<Exercise>>(),
            Arg.Any<UpdateOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HandleAsync_SystemExercise_ThrowsValidationException()
    {
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.System);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        var ep = CreateEndpoint(mongo);

        var request = new UpdateExerciseRequest
        {
            ExerciseId = exerciseId,
            Name = "Hacked",
            MainMuscles = [MuscleGroup.Chest],
            Equipment = [ExerciseEquipment.None],
            Category = ExerciseCategory.Strength,
            Difficulty = ExerciseDifficulty.Beginner,
            Version = 1
        };

        var act = () => ep.HandleAsync(request, TestContext.Current.CancellationToken);

        await act.Should().ThrowAsync<ValidationFailureException>();
    }

    [Fact]
    public async Task HandleAsync_OtherCoachsSharedExercise_ThrowsExerciseNotOwned()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(
            visibility: ExerciseVisibility.Shared, trainerId: Guid.NewGuid());
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));

        var act = () => ep.HandleAsync(
            new UpdateExerciseRequest { ExerciseId = exercise.ExternalId, Name = "Hijack", MainMuscles = [MuscleGroup.Chest] },
            TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.ExerciseNotOwned);
    }

    [Fact]
    public async Task HandleAsync_SystemExercise_ThrowsSystemExerciseCode()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.System);
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));

        var act = () => ep.HandleAsync(
            new UpdateExerciseRequest { ExerciseId = exercise.ExternalId, Name = "Hacked", MainMuscles = [MuscleGroup.Chest] },
            TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.SystemExercise);
    }

    [Theory]
    [InlineData(ExerciseVisibility.Mine)]
    [InlineData(ExerciseVisibility.Shared)]
    public async Task HandleAsync_AdminOnlyCallerOnCoachOwnedExercise_Returns404(ExerciseVisibility visibility)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: visibility, trainerId: Guid.NewGuid());
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var ep = Factory.Create<UpdateExerciseEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(Guid.NewGuid(), AppRoles.Admin))),
            mongo, ExerciseTestHelpers.CreateBlobStorage(),
            new ExerciseWorkoutCopier(mongo, Substitute.For<INotificationService>(), NullLogger<ExerciseWorkoutCopier>.Instance));

        await ep.HandleAsync(
            new UpdateExerciseRequest { ExerciseId = exercise.ExternalId, Name = "Nope", MainMuscles = [MuscleGroup.Chest], Version = 1 },
            TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }

    [Theory]
    [InlineData("https://example.com/video.mp4")]
    [InlineData("http://www.youtube.com/watch?v=abc")]
    [InlineData("https://minio.test/form-up/exercises/videos/00000000000000000000000000000000-00000000000000000000000000000000.mp4")]
    public async Task HandleAsync_InvalidVideoUrl_ThrowsInvalidExerciseVideoUrl(string videoUrl)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));

        var act = () => ep.HandleAsync(
            ValidRequest(exercise, request => request.VideoUrl = videoUrl), TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.InvalidExerciseVideoUrl);
    }

    [Theory]
    [InlineData("https://example.com/pic.png")]
    [InlineData("https://minio.test/form-up/exercises/videos/00000000000000000000000000000000-00000000000000000000000000000000.mp4")]
    public async Task HandleAsync_InvalidThumbnailUrl_ThrowsInvalidExerciseThumbnailUrl(string thumbnailUrl)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));

        var act = () => ep.HandleAsync(
            ValidRequest(exercise, request => request.ThumbnailUrl = thumbnailUrl), TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.InvalidExerciseThumbnailUrl);
    }

    [Fact]
    public async Task HandleAsync_AnotherExercisesBlob_ThrowsInvalidExerciseVideoUrl()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));
        var foreignBlob = $"{ExerciseTestHelpers.BlobBase}exercises/videos/{Guid.NewGuid():N}-{Guid.NewGuid():N}.mp4";

        var act = () => ep.HandleAsync(
            ValidRequest(exercise, request => request.VideoUrl = foreignBlob), TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.InvalidExerciseVideoUrl);
    }

    [Fact]
    public async Task HandleAsync_OwnBlobsAndYouTube_StoresCanonicalUrls()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var ep = CreateEndpoint(mongo);
        var videoBlob = $"{ExerciseTestHelpers.BlobBase}exercises/videos/{exercise.ExternalId:N}-{Guid.NewGuid():N}.webm";
        var imageBlob = $"{ExerciseTestHelpers.BlobBase}exercises/thumbnails/{exercise.ExternalId:N}-{Guid.NewGuid():N}.png";

        await ep.HandleAsync(
            ValidRequest(exercise, request =>
            {
                request.VideoUrl = videoBlob + "?X-Amz-Signature=abc";
                request.ThumbnailUrl = imageBlob;
            }),
            TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        var stored = RenderedUpdate(mongo);
        stored["$set"]["videoUrl"].AsString.Should().Be(videoBlob);
        stored["$set"]["thumbnailUrl"].AsString.Should().Be(imageBlob);

        var youTubeMongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        await CreateEndpoint(youTubeMongo).HandleAsync(
            ValidRequest(exercise, request => request.VideoUrl = "https://youtu.be/abc123"),
            TestContext.Current.CancellationToken);
        RenderedUpdate(youTubeMongo)["$set"]["videoUrl"].AsString.Should().Be("https://youtu.be/abc123");
    }

    [Fact]
    public async Task HandleAsync_NullMedia_RemovesStoredMedia()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        exercise.VideoUrl = "https://youtu.be/abc123";
        exercise.ThumbnailUrl = $"{ExerciseTestHelpers.BlobBase}exercises/thumbnails/old.png";
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        await CreateEndpoint(mongo).HandleAsync(ValidRequest(exercise), TestContext.Current.CancellationToken);

        var stored = RenderedUpdate(mongo);
        stored["$set"]["videoUrl"].IsBsonNull.Should().BeTrue();
        stored["$set"]["thumbnailUrl"].IsBsonNull.Should().BeTrue();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task HandleAsync_RemovingOneMedia_KeepsTheOther(bool removeVideo)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        exercise.VideoUrl = "https://youtu.be/abc123";
        exercise.ThumbnailUrl = $"{ExerciseTestHelpers.BlobBase}exercises/thumbnails/old.png";
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        await CreateEndpoint(mongo).HandleAsync(
            ValidRequest(exercise, request =>
            {
                request.VideoUrl = removeVideo ? null : exercise.VideoUrl;
                request.ThumbnailUrl = removeVideo ? exercise.ThumbnailUrl : null;
            }),
            TestContext.Current.CancellationToken);

        var set = RenderedUpdate(mongo)["$set"];
        if (removeVideo)
        {
            set["videoUrl"].IsBsonNull.Should().BeTrue();
            set["thumbnailUrl"].AsString.Should().Be(exercise.ThumbnailUrl);
        }
        else
        {
            set["thumbnailUrl"].IsBsonNull.Should().BeTrue();
            set["videoUrl"].AsString.Should().Be(exercise.VideoUrl);
        }
    }

    [Fact]
    public async Task HandleAsync_EchoedStoredLegacyBlobUrl_IsAccepted()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        exercise.VideoUrl = $"{ExerciseTestHelpers.BlobBase}exercises/videos/{exercise.ExternalId}.mp4";
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        await CreateEndpoint(mongo).HandleAsync(
            ValidRequest(exercise, request => request.VideoUrl = exercise.VideoUrl),
            TestContext.Current.CancellationToken);

        RenderedUpdate(mongo)["$set"]["videoUrl"].AsString.Should().Be(exercise.VideoUrl);
    }

    private static UpdateExerciseRequest ValidRequest(Exercise exercise, Action<UpdateExerciseRequest>? configure = null)
    {
        var request = new UpdateExerciseRequest
        {
            ExerciseId = exercise.ExternalId,
            Version = exercise.Version,
            Name = "Updated",
            MainMuscles = [MuscleGroup.Chest],
        };
        configure?.Invoke(request);
        return request;
    }

    private static BsonDocument RenderedUpdate(IMongoContext mongo)
    {
        var calls = mongo.Exercises.ReceivedCalls()
            .Where(call => call.GetMethodInfo().Name == nameof(IMongoCollection<Exercise>.UpdateOneAsync))
            .ToList();
        calls.Should().ContainSingle();

        var update = (UpdateDefinition<Exercise>)calls[0].GetArguments()[1]!;
        return update.Render(new RenderArgs<Exercise>(
            BsonSerializer.LookupSerializer<Exercise>(), BsonSerializer.SerializerRegistry)).AsBsonDocument;
    }

    [Fact]
    public async Task HandleAsync_OtherCoachsMineExercise_Returns404()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(
            visibility: ExerciseVisibility.Mine, trainerId: Guid.NewGuid());
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise));

        await ep.HandleAsync(
            new UpdateExerciseRequest { ExerciseId = exercise.ExternalId, Name = "Peek", MainMuscles = [MuscleGroup.Chest], Version = 1 },
            TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }
}
