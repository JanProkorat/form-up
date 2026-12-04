using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Exercises.GenerateUploadUrl;
using FormUp.Tests.Endpoints;
using FluentValidation;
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
