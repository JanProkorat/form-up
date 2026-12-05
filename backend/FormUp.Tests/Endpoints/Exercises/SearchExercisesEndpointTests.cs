using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Exercises.SearchExercises;
using FormUp.Application.Infrastructure.Data.MongoDb;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Tests for <see cref="SearchExercisesEndpoint"/>.
/// </summary>
public class SearchExercisesEndpointTests
{
    private static SearchExercisesEndpoint CreateEndpoint(IMongoContext mongo) =>
        Factory.Create<SearchExercisesEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(Guid.NewGuid(), AppRoles.Trainer))),
            mongo);

    [Fact]
    public async Task HandleAsync_NoFilters_ReturnsAllExercises()
    {
        var exercises = new[]
        {
            ExerciseTestHelpers.CreateExercise(name: "Bench Press"),
            ExerciseTestHelpers.CreateExercise(name: "Squat")
        };
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercises);
        var ep = CreateEndpoint(mongo);

        await ep.HandleAsync(new SearchExercisesRequest(), TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        ep.HttpContext.Response.Headers["X-Total-Count"].ToString().Should().Be("2");
    }

    [Fact]
    public async Task HandleAsync_WithQuery_ReturnsFilteredResults()
    {
        var exercises = new[]
        {
            ExerciseTestHelpers.CreateExercise(name: "Bench Press")
        };
        var mongo = ExerciseTestHelpers.CreateMockMongo(exercises);
        var ep = CreateEndpoint(mongo);

        var request = new SearchExercisesRequest { Query = "bench" };
        await ep.HandleAsync(request, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
    }
}
