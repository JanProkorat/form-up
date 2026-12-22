using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.SessionExecutions.UpdateWorkout;
using FormUp.Application.Features.TrainingPlans.FinishSession;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Endpoints.TrainingPlans;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.SessionExecutions;

/// <summary>
/// Proves on real MongoDB that a client's progress save and a coach's finish never overwrite each other.
/// </summary>
[Collection(TestCollection.Name)]
public class UpdateWorkoutFinishRaceIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateTime Earlier => DateTime.UtcNow.AddHours(-1);

    [Fact]
    public async Task Save_SessionFinishedAfterItWasRead_Returns404AndKeepsTheFinishedRecord()
    {
        var (world, record) = await SeedAsync();
        using var scope = factory.Services.CreateScope();
        var real = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var reads = 0;
        var mongo = Substitute.For<IMongoContext>();
        mongo.SessionExecutions.Returns(_ =>
        {
            // The second access is the save that follows the read.
            if (++reads == 2)
            {
                Finish(real, record.ExternalId);
            }

            return real.SessionExecutions;
        });

        var endpoint = SaveEndpoint(world, scope.ServiceProvider, mongo, Substitute.For<IRealtimeNotifier>());

        await endpoint.HandleAsync(Request(world, record.ExternalId, completedAt: null), Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(404);
        var stored = (await world.LoadExecutionsAsync()).Single();
        stored.Status.Should().Be(SessionExecutionStatus.Completed);
        stored.Performance!.Workouts.Should().BeEmpty();
    }

    [Fact]
    public async Task Save_SessionFinishedBeforeThePrFlagWrite_KeepsTheFinishedRecord()
    {
        var (world, record) = await SeedAsync();
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var notifier = Substitute.For<IRealtimeNotifier>();
        notifier.NotifyAsync(Arg.Any<Guid>(), "personalrecordachieved", Arg.Any<object>(), Arg.Any<CancellationToken>())
            .Returns(_ =>
            {
                Finish(mongo, record.ExternalId);
                return Task.CompletedTask;
            });

        var endpoint = SaveEndpoint(world, scope.ServiceProvider, mongo, notifier);

        await endpoint.HandleAsync(Request(world, record.ExternalId, DateTime.UtcNow), Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(200);
        (await world.LoadExecutionsAsync()).Single().Status.Should().Be(SessionExecutionStatus.Completed);
    }

    [Fact]
    public async Task Finish_ClientSavedAfterTheRecordWasRead_Returns409AndKeepsTheSets()
    {
        var (world, record) = await SeedAsync();
        using var scope = factory.Services.CreateScope();
        var services = scope.ServiceProvider;
        var lockService = Substitute.For<ISessionLockService>();
        lockService.GetStateAsync(Arg.Any<IEnumerable<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(async _ =>
            {
                var saved = await world.Client.Http.PutAsJsonAsync(
                    $"/client/training/logs/{record.ExternalId}",
                    Request(world, record.ExternalId, DateTime.UtcNow), Ct);
                saved.StatusCode.Should().Be(HttpStatusCode.OK);
                return (IReadOnlyList<SessionLock>)Array.Empty<SessionLock>();
            });

        var endpoint = Factory.Create<FinishSessionEndpoint>(
            context => Prepare(context, world.Trainer, AppRoles.Trainer),
            services.GetRequiredService<IMongoContext>(),
            services.GetRequiredService<IWorkoutCompletionService>(),
            services.GetRequiredService<IClientLinkAuthorizationService>(),
            services.GetRequiredService<IApplicationDbContext>(),
            lockService);

        await endpoint.HandleAsync(
            new FinishSessionRequest { PlanId = world.Plan.ExternalId, SessionId = world.Session.SessionId }, Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(409);
        var stored = (await world.LoadExecutionsAsync()).Single();
        stored.Status.Should().Be(SessionExecutionStatus.Partial);
        stored.Exercises.Should().ContainSingle().Which.Sets.Should().ContainSingle();
    }

    private async Task<(FinishSessionFixture World, SessionExecution Record)> SeedAsync()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        var record = await world.SeedAsync(
            DateTime.UtcNow,
            performance: new SessionExecutionPerformance { StartedAt = Earlier },
            ticked: [world.Dips.ExerciseId],
            updated: Earlier);
        return (world, record);
    }

    private static UpdateWorkoutRequest Request(FinishSessionFixture world, Guid logId, DateTime? completedAt) => new()
    {
        LogId = logId,
        Exercises =
        [
            new UpdateWorkoutExerciseRequest
            {
                WorkoutId = world.Strength.WorkoutId,
                ExerciseExternalId = world.Bench.ExerciseExternalId,
                ExerciseName = world.Bench.ExerciseName,
                Sets = [new UpdateWorkoutSetRequest { SetNumber = 1, Reps = 5, WeightKg = 50, CompletedAt = completedAt }]
            }
        ]
    };

    private static UpdateWorkoutEndpoint SaveEndpoint(
        FinishSessionFixture world, IServiceProvider services, IMongoContext mongo, IRealtimeNotifier notifier) =>
        Factory.Create<UpdateWorkoutEndpoint>(
            context => Prepare(context, world.Client, AppRoles.Client),
            mongo,
            services.GetRequiredService<IApplicationDbContext>(),
            notifier,
            NullLogger<UpdateWorkoutEndpoint>.Instance);

    private static void Finish(IMongoContext mongo, Guid logId) =>
        mongo.SessionExecutions.UpdateOne(
            e => e.ExternalId == logId,
            Builders<SessionExecution>.Update.Set(e => e.Status, SessionExecutionStatus.Completed),
            cancellationToken: Ct);

    private static void Prepare(Microsoft.AspNetCore.Http.DefaultHttpContext context, Actor actor, string role)
    {
        context.Request.HttpContext.User = new ClaimsPrincipal(
            new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(actor.UserId, role)));
        context.Response.Body = new MemoryStream();
    }
}
