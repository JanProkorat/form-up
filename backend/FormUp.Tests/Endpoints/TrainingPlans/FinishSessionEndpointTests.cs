using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.TrainingPlans.FinishSession;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NSubstitute;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// The coach finish keeps only what the client did, on the day the client did it.
/// </summary>
[Collection(TestCollection.Name)]
public class FinishSessionEndpointTests(FitnessApiFactory factory)
{
    private static readonly DateTime Day = DateTime.UtcNow.Date.AddDays(-4);

    [Fact]
    public async Task Finish_TicksOnly_AddsNoSetsAndLeavesUndoneExercisesUndone()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        await world.SeedAsync(Day, created: Day.AddHours(9), ticked: [world.Bench.ExerciseId]);

        var response = await world.FinishAsync();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = (await world.LoadExecutionsAsync()).Should().ContainSingle().Subject;
        stored.Status.Should().Be(SessionExecutionStatus.Completed);
        stored.Date.Should().Be(Day);
        stored.Performance!.Workouts.Should().BeEmpty();
        stored.Performance.StartedAt.Should().Be(Day.AddHours(9));
        stored.Performance.CompletedAt.Should().Be(Day.AddHours(9));
        stored.CompletedExerciseInstanceIds.Should().Equal(world.Bench.ExerciseId);
        stored.CompletedWorkoutIds.Should().BeNull();

        var clientPlan = await world.Client.Http.GetFromJsonAsync<JsonElement>(
            $"/client/training/plans/{world.Plan.ExternalId}", TestContext.Current.CancellationToken);
        var session = clientPlan.GetProperty("weeks")[0].GetProperty("sessions")[0];
        session.GetProperty("isCompleted").GetBoolean().Should().BeTrue();
        session.GetProperty("completedExerciseCount").GetInt32().Should().Be(1);
        session.GetProperty("totalExerciseCount").GetInt32().Should().Be(4);
    }

    [Fact]
    public async Task Finish_DraftLog_KeepsOnlyLoggedSetsAndGivesNoRecordForUnloggedOnes()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        // A heavy set in history that was never completed must not hide the new record.
        await world.SeedAsync(
            Day.AddDays(-7),
            sessionId: Guid.NewGuid(),
            status: SessionExecutionStatus.Completed,
            performance: Log(
                world,
                FinishSessionFixture.Logged(world.Bench, 40, Day.AddDays(-7)),
                FinishSessionFixture.Logged(world.Bench, 200, [null])));
        var draft = Log(world, FinishSessionFixture.Logged(world.Bench, 45, Day.AddHours(11), null));
        draft.Mood = 4;
        draft.Notes = "Shoulder felt tight";
        // A stored DateUpdated (millisecond precision in Mongo) must still satisfy the write guard.
        await world.SeedAsync(Day, performance: draft, updated: DateTime.UtcNow);

        var response = await world.FinishAsync();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = (await world.LoadExecutionsAsync()).Single();
        var sets = stored.Performance!.Workouts.Should().ContainSingle().Subject
            .Exercises.Should().ContainSingle().Subject.Sets;
        sets.Select(s => s.CompletedAt).Should().Equal(Day.AddHours(11), null);
        sets.Select(s => s.IsPR).Should().Equal(true, false);
        stored.Performance.CompletedAt.Should().Be(Day.AddHours(11));
        stored.Performance.Mood.Should().Be(4);
        stored.Performance.Notes.Should().Be("Shoulder felt tight");
        stored.CompletedExerciseInstanceIds.Should().BeEmpty();
        (await CountRecordNotificationsAsync(world)).Should().Be(1);
    }

    [Fact]
    public async Task Finish_SessionDoneDaysAgoInNonUtcZone_KeepsTheClientsDay()
    {
        var world = await FinishSessionFixture.CreateAsync(factory, clientTimeZone: "Pacific/Auckland");
        // The morning of Day in Auckland is still the previous day in UTC.
        var setAt = Day.AddHours(-4);
        await world.SeedAsync(
            Day, created: setAt, performance: Log(world, FinishSessionFixture.Logged(world.Bench, 45, setAt)));

        var response = await world.FinishAsync();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = (await world.LoadExecutionsAsync()).Should().ContainSingle().Subject;
        stored.Date.Should().Be(Day);
        stored.Performance!.CompletedAt.Should().Be(setAt);
    }

    [Fact]
    public async Task Finish_WorkoutCrossingLocalMidnight_UsesTheLastSetOfTheRecordsDay()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Prague");
        DateTime Local(double hours) => TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(Day.AddHours(hours), DateTimeKind.Unspecified), zone);
        var world = await FinishSessionFixture.CreateAsync(factory, clientTimeZone: "Europe/Prague");
        await world.SeedAsync(
            Day, performance: Log(world, FinishSessionFixture.Logged(world.Bench, 45, Local(23.75), Local(24.25))));

        var response = await world.FinishAsync();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = (await world.LoadExecutionsAsync()).Single();
        stored.Date.Should().Be(Day);
        stored.Performance!.CompletedAt.Should().Be(Local(23.75));
    }

    [Fact]
    public async Task Finish_OldClientSendingCompletedAt_IgnoresItAndReturns200()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        await world.SeedAsync(Day, created: Day.AddHours(9), ticked: [world.Bench.ExerciseId]);

        var response = await world.FinishAsync(new { completedAt = DateTime.UtcNow.AddDays(3) });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await world.LoadExecutionsAsync()).Single().Performance!.CompletedAt.Should().Be(Day.AddHours(9));
    }

    [Theory]
    [InlineData("all-ticked", ErrorCodes.SessionAlreadyCompleted)]
    [InlineData("no-record", ErrorCodes.SessionNotStarted)]
    [InlineData("opened-only", ErrorCodes.SessionNotStarted)]
    [InlineData("live-lock", ErrorCodes.SessionLocked)]
    public async Task Finish_SessionNotFinishable_Returns409(string state, string expectedCode)
    {
        var ct = TestContext.Current.CancellationToken;
        var world = await FinishSessionFixture.CreateAsync(factory);

        if (state == "all-ticked")
        {
            await world.SeedAsync(Day, ticked: world.Session.AllExercises.Select(e => e.ExerciseId));
        }
        else if (state == "opened-only")
        {
            await world.SeedAsync(Day, performance: Log(world, FinishSessionFixture.Logged(world.Bench, 45, [null])));
        }
        else if (state == "live-lock")
        {
            await world.SeedAsync(Day, ticked: [world.Bench.ExerciseId]);
            using var scope = factory.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<ISessionLockService>().AcquireAsync(
                world.Session.SessionId, world.Plan.ExternalId, world.Client.UserId, world.Trainer.UserId,
                LockHolder.Client, LockType.Live, TimeSpan.FromHours(1), ct);
        }

        var response = await world.FinishAsync();

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
        problem.GetProperty("errorCode").GetString().Should().Be(expectedCode);
        (await world.LoadExecutionsAsync()).Should().OnlyContain(e => e.Status == SessionExecutionStatus.Partial);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task FinishAndRead_CallerWithoutAccess_Returns404(bool otherCoach)
    {
        var ct = TestContext.Current.CancellationToken;
        var world = await FinishSessionFixture.CreateAsync(factory, canViewTrainingPlans: otherCoach);
        await world.SeedAsync(Day, ticked: [world.Bench.ExerciseId]);
        var caller = world.Trainer;

        if (otherCoach)
        {
            caller = await TestActors.Trainer(factory).CreateAsync(ct);
            await TestActors.Link(factory, caller, world.Client).CreateAsync(ct);
        }

        var finish = await caller.Http.PostAsJsonAsync(world.FinishRoute, new { }, ct);
        var read = await caller.Http.GetAsync($"/training/plans/{world.Plan.ExternalId}", ct);

        finish.StatusCode.Should().Be(HttpStatusCode.NotFound);
        read.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Finish_SessionNotInPlan_Returns404()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);

        var response = await world.Trainer.Http.PostAsJsonAsync(
            $"/trainer/training/plans/{world.Plan.ExternalId}/sessions/{Guid.NewGuid()}/finish",
            new { },
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Complete_ClientSavedASetAfterTheRead_WritesNothingAndSendsNoRecordNotice()
    {
        var ct = TestContext.Current.CancellationToken;
        var world = await FinishSessionFixture.CreateAsync(factory);
        await world.SeedAsync(
            Day, performance: Log(world, FinishSessionFixture.Logged(world.Bench, 45, Day.AddHours(10))));
        var stale = (await world.LoadExecutionsAsync()).Single();

        var save = await world.Client.Http.PutAsJsonAsync(
            $"/client/training/logs/{stale.ExternalId}",
            new
            {
                exercises = new[]
                {
                    new
                    {
                        workoutId = world.Strength.WorkoutId,
                        exerciseExternalId = world.Bench.ExerciseExternalId,
                        exerciseName = world.Bench.ExerciseName,
                        sets = new[]
                        {
                            new { setNumber = 1, reps = 5, weightKg = 45, completedAt = Day.AddHours(10) },
                            new { setNumber = 2, reps = 5, weightKg = 50, completedAt = Day.AddHours(11) }
                        }
                    }
                }
            },
            ct);
        save.StatusCode.Should().Be(HttpStatusCode.OK);

        using var scope = factory.Services.CreateScope();
        var written = await scope.ServiceProvider.GetRequiredService<IWorkoutCompletionService>()
            .CompleteKeepingRecordedWorkAsync(stale, Day.AddHours(10), ct);

        written.Should().BeFalse();
        var stored = (await world.LoadExecutionsAsync()).Single();
        stored.Status.Should().Be(SessionExecutionStatus.Partial);
        stored.Performance!.Workouts.Single().Exercises.Single().Sets.Should().HaveCount(2);
        (await CountRecordNotificationsAsync(world)).Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_RecordChangedMeanwhile_Returns409()
    {
        var trainerId = Guid.NewGuid();
        var sessionId = Guid.NewGuid();
        var instanceId = Guid.NewGuid();
        var plan = TrainingPlanTestHelpers.CreatePlanWithSession(
            new TrainingSession
            {
                SessionId = sessionId,
                StandaloneExercises = [new SessionExercise { ExerciseId = instanceId }, new SessionExercise()]
            },
            trainerId: trainerId);
        var record = new SessionExecution
        {
            ClientId = plan.ClientId,
            SessionId = sessionId,
            Date = Day,
            CompletedExerciseInstanceIds = [instanceId]
        };
        var endpoint = Factory.Create<FinishSessionEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(trainerId, AppRoles.Trainer))),
            TrainingPlanTestHelpers.CreateMockMongoWithExecutions([plan], [record]),
            Substitute.For<IWorkoutCompletionService>(),
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            new MockDbBuilder().Build(),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await endpoint.HandleAsync(
            new FinishSessionRequest { PlanId = plan.ExternalId, SessionId = sessionId },
            TestContext.Current.CancellationToken);

        endpoint.HttpContext.Response.StatusCode.Should().Be(409);
    }

    private static SessionExecutionPerformance Log(FinishSessionFixture world, params WorkoutExercise[] exercises) => new()
    {
        StartedAt = DateTime.UnixEpoch,
        Workouts = [new LoggedWorkout { WorkoutId = world.Strength.WorkoutId, Exercises = exercises.ToList() }]
    };

    private async Task<int> CountRecordNotificationsAsync(FinishSessionFixture world)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.Notifications.CountAsync(
            n => n.RecipientUserId == world.Trainer.UserId && n.Type == NotificationType.PersonalRecord,
            TestContext.Current.CancellationToken);
    }
}
