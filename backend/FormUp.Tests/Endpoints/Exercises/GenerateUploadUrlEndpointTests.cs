using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Exercises.GenerateUploadUrl;
using FormUp.Tests.Endpoints;
using FluentValidation;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Tests for <see cref="GenerateUploadUrlEndpoint"/>.
/// </summary>
public class GenerateUploadUrlEndpointTests
{
    private readonly Guid _trainerId = Guid.NewGuid();

    [Fact]
    public async Task HandleAsync_ValidRequest_ReturnsUploadUrl()
    {
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.Mine,
            trainerId: _trainerId);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);

        var blobStorage = Substitute.For<IBlobStorageService>();
        blobStorage.GenerateUploadUrlAsync(
                Arg.Any<string>(),
                Arg.Any<string>(),
                Arg.Any<TimeSpan>(),
                Arg.Any<CancellationToken>())
            .Returns(new BlobUploadUrl("https://minio/upload?token=abc", "https://minio/form-up/exercises/videos/test.mp4"));

        var ep = Factory.Create<GenerateUploadUrlEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo, blobStorage);

        await ep.HandleAsync(new GenerateUploadUrlRequest
        {
            ExerciseId = exerciseId,
            ContentType = "video/mp4"
        }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
    }

    [Theory]
    [InlineData("video/mp4", "exercises/videos/", ".mp4")]
    [InlineData("video/webm", "exercises/videos/", ".webm")]
    [InlineData("video/quicktime", "exercises/videos/", ".mov")]
    [InlineData("image/jpeg", "exercises/thumbnails/", ".jpg")]
    [InlineData("image/png", "exercises/thumbnails/", ".png")]
    [InlineData("image/webp", "exercises/thumbnails/", ".webp")]
    public async Task HandleAsync_AcceptedContentType_UsesTypeSpecificKey(string contentType, string prefix, string extension)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId);
        var blobStorage = ExerciseTestHelpers.CreateBlobStorage();
        var ep = CreateEndpoint(ExerciseTestHelpers.CreateMockMongo(exercise), blobStorage);

        await ep.HandleAsync(
            new GenerateUploadUrlRequest { ExerciseId = exercise.ExternalId, ContentType = contentType },
            TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        await blobStorage.Received(1).GenerateUploadUrlAsync(
            Arg.Is<string>(key => key.StartsWith(prefix + exercise.ExternalId.ToString("N") + "-") && key.EndsWith(extension)),
            contentType, Arg.Any<TimeSpan>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HandleAsync_CalledTwice_ReturnsNewKeyEachTimeAndLeavesDocumentUnchanged()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(visibility: ExerciseVisibility.Mine, trainerId: _trainerId, version: 4);
        exercise.VideoUrl = "https://youtu.be/abc123";
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var blobStorage = ExerciseTestHelpers.CreateBlobStorage();
        var request = new GenerateUploadUrlRequest { ExerciseId = exercise.ExternalId, ContentType = "video/mp4" };

        var first = CreateEndpoint(mongo, blobStorage);
        await first.HandleAsync(request, TestContext.Current.CancellationToken);
        var second = CreateEndpoint(mongo, blobStorage);
        await second.HandleAsync(request, TestContext.Current.CancellationToken);

        var keys = blobStorage.ReceivedCalls()
            .Where(call => call.GetMethodInfo().Name == nameof(IBlobStorageService.GenerateUploadUrlAsync))
            .Select(call => (string)call.GetArguments()[0]!)
            .ToList();
        keys.Should().HaveCount(2).And.OnlyHaveUniqueItems();

        await mongo.Exercises.DidNotReceiveWithAnyArgs().UpdateOneAsync(
            default(FilterDefinition<Exercise>)!, default(UpdateDefinition<Exercise>)!, default, default);
        exercise.Version.Should().Be(4);
        exercise.VideoUrl.Should().Be("https://youtu.be/abc123");
        exercise.ThumbnailUrl.Should().BeNull();
    }

    private GenerateUploadUrlEndpoint CreateEndpoint(IMongoContext mongo, IBlobStorageService blobStorage) =>
        Factory.Create<GenerateUploadUrlEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo, blobStorage);

    [Fact]
    public async Task HandleAsync_SystemExercise_ThrowsValidationException()
    {
        var exerciseId = Guid.NewGuid();
        var exercise = ExerciseTestHelpers.CreateExercise(
            externalId: exerciseId,
            visibility: ExerciseVisibility.System);
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercise);
        var blobStorage = Substitute.For<IBlobStorageService>();

        var ep = Factory.Create<GenerateUploadUrlEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo, blobStorage);

        var act = () => ep.HandleAsync(new GenerateUploadUrlRequest
        {
            ExerciseId = exerciseId,
            ContentType = "video/mp4"
        }, TestContext.Current.CancellationToken);

        await act.Should().ThrowAsync<ValidationFailureException>();
    }

    [Fact]
    public async Task HandleAsync_OtherCoachsSharedExercise_ThrowsExerciseNotOwned()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(
            visibility: ExerciseVisibility.Shared, trainerId: Guid.NewGuid());
        var ep = Factory.Create<GenerateUploadUrlEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            ExerciseTestHelpers.CreateMockMongo(exercise), Substitute.For<IBlobStorageService>());

        var act = () => ep.HandleAsync(
            new GenerateUploadUrlRequest { ExerciseId = exercise.ExternalId, ContentType = "video/mp4" },
            TestContext.Current.CancellationToken);

        (await act.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().Contain(failure => failure.ErrorCode == ErrorCodes.ExerciseNotOwned);
    }

    [Fact]
    public async Task HandleAsync_AdminOnlyCallerOnCoachOwnedExercise_Returns404()
    {
        var exercise = ExerciseTestHelpers.CreateExercise(
            visibility: ExerciseVisibility.Shared, trainerId: Guid.NewGuid());
        var ep = Factory.Create<GenerateUploadUrlEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(Guid.NewGuid(), AppRoles.Admin))),
            ExerciseTestHelpers.CreateMockMongo(exercise), Substitute.For<IBlobStorageService>());

        await ep.HandleAsync(
            new GenerateUploadUrlRequest { ExerciseId = exercise.ExternalId, ContentType = "video/mp4" },
            TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }
}
