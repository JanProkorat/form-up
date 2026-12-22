using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests for what a coach may still change in a published training plan.
/// Week 1 is entirely past, week 2 is the current week, week 3 is entirely in the future.
/// </summary>
[Collection(TestCollection.Shard2)]
public class UpdateTrainingPlanLockTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Save_BreakingSeveralLocks_ListsEveryOneAndStoresNothing()
    {
        var scenario = await SeedAsync();
        var before = await ReadRawAsync(scenario.Plan.ExternalId);
        var request = ToRequest(scenario.Plan);
        var past = request.Weeks[0];
        var future = request.Weeks[2];

        Find(future, scenario.Finished).Workouts[0].Exercises[0].Sets[0].Reps = 99;
        Find(future, scenario.Partial).DayOfWeek = 6;
        future.Sessions.Remove(Find(future, scenario.Standalone));
        Find(future, scenario.Live).Name = "Renamed";
        Find(past, scenario.PastFirst).Notes = "changed";
        past.DayNotes![1] = "another day note";
        past.Sessions.Add(NewSession(3, "Late addition"));

        var (status, body) = await PutAsync(scenario, request);

        status.Should().Be(HttpStatusCode.Conflict, body);
        using var problem = JsonDocument.Parse(body);
        problem.RootElement.GetProperty("errorCode").GetString().Should().Be("TRAINING_SESSIONS_LOCKED");
        problem.RootElement.GetProperty("sessions").EnumerateArray()
            .Select(entry => (
                Name: entry.GetProperty("name").GetString(),
                Week: entry.GetProperty("weekNumber").GetInt32(),
                Day: entry.GetProperty("dayOfWeek").GetInt32(),
                Reason: entry.GetProperty("reason").GetString(),
                HasId: entry.GetProperty("sessionId").ValueKind != JsonValueKind.Null))
            .Should().BeEquivalentTo(
            [
                ((string?)"Finished", 3, 1, (string?)"Finished", true),
                ("Partial", 3, 2, "Started", true),
                ("Standalone", 3, 3, "Started", true),
                ("Live", 3, 4, "Started", true),
                ("Past first", 1, 1, "DayPassed", true),
                ((string?)null, 1, 1, "DayPassed", false),
                ("Late addition", 1, 3, "DayPassed", false)
            ]);
        (await ReadRawAsync(scenario.Plan.ExternalId)).Should().Be(before);
    }

    [Fact]
    public async Task Save_AllowedChanges_KeepsStoredInstancesOfLockedSessions()
    {
        var scenario = await SeedAsync();
        var request = ToRequest(scenario.Plan);
        var past = request.Weeks[0];
        var future = request.Weeks[2];

        // Same content as stored, but written the way an editor rewrites it.
        var finished = Find(future, scenario.Finished);
        finished.Notes = "";
        finished.Workouts[0].WorkoutId = Guid.NewGuid();
        finished.Workouts[0].Notes = "";
        finished.Workouts[0].Exercises[0].ExerciseId = null;
        finished.Workouts[0].Order = 4;
        finished.Workouts[0].Exercises[0].Order = 3;
        finished.SourceSessionTemplateId = Guid.NewGuid();
        finished.Order = 2;
        var added = NewSession(1, "Before the finished one");
        future.Sessions.Add(added);
        Find(future, scenario.Open).Name = "Edited open";
        future.Note = "new week note";

        // Stored orders on this past day are 1 and 3: same sequence, renumbered.
        Find(past, scenario.PastSecond).Order = 2;
        past.Note = "past week note";

        var (status, body) = await PutAsync(scenario, request);

        status.Should().Be(HttpStatusCode.OK, body);
        var stored = await ReadAsync(scenario.Plan.ExternalId);
        var sessions = stored.Weeks.SelectMany(w => w.Days).SelectMany(d => d.Sessions).ToList();
        var storedFinished = sessions.Single(s => s.SessionId == scenario.Finished);
        var seeded = scenario.Plan.Weeks[2].Days[0].Sessions[0];
        storedFinished.Order.Should().Be(2);
        storedFinished.SourceSessionTemplateId.Should().BeNull();
        storedFinished.Workouts[0].WorkoutId.Should().Be(seeded.Workouts[0].WorkoutId);
        storedFinished.Workouts[0].Order.Should().Be(1);
        storedFinished.Workouts[0].Exercises[0].ExerciseId.Should().Be(seeded.Workouts[0].Exercises[0].ExerciseId);
        sessions.Single(s => s.SessionId == scenario.PastSecond).Order.Should().Be(3);
        sessions.Single(s => s.SessionId == scenario.Open).Name.Should().Be("Edited open");
        sessions.Should().ContainSingle(s => s.Name == "Before the finished one" && s.Order == 1);
        stored.Weeks[0].Note.Should().Be("past week note");
    }

    [Fact]
    public async Task Save_RemovingAPublishedWeekWithAFinishedSession_NamesTheSession()
    {
        var scenario = await SeedAsync();
        var request = ToRequest(scenario.Plan);
        request.Weeks.RemoveAt(2);

        var (status, body) = await PutAsync(scenario, request);

        status.Should().Be(HttpStatusCode.Conflict, body);
        body.Should().Contain("TRAINING_SESSIONS_LOCKED").And.Contain(scenario.Finished.ToString());
    }

    [Fact]
    public async Task Save_ReorderingAPastDay_IsDayPassed()
    {
        var scenario = await SeedAsync();
        var request = ToRequest(scenario.Plan);
        Find(request.Weeks[0], scenario.PastFirst).Order = 5;

        var (status, body) = await PutAsync(scenario, request);

        status.Should().Be(HttpStatusCode.Conflict, body);
        body.Should().Contain("DayPassed").And.Contain(scenario.PastSecond.ToString());
    }

    [Fact]
    public async Task Save_SwappingAWorkoutAndAStandaloneExerciseInALockedSession_IsRefused()
    {
        var scenario = await SeedAsync();
        var request = ToRequest(scenario.Plan);
        var session = Find(request.Weeks[2], scenario.Standalone);
        session.Workouts[0].Order = 2;
        session.StandaloneExercises[0].Order = 1;

        var (status, body) = await PutAsync(scenario, request);

        status.Should().Be(HttpStatusCode.Conflict, body);
        body.Should().Contain("Started").And.Contain(scenario.Standalone.ToString());
    }

    [Fact]
    public async Task Save_OutdatedVersionThatAlsoBreaksALock_IsAVersionConflict_AndAnotherCoachGets404()
    {
        var scenario = await SeedAsync();
        var request = ToRequest(scenario.Plan);
        request.Weeks[2].Sessions.Clear();
        request.Version = scenario.Plan.Version + 1;

        var (status, body) = await PutAsync(scenario, request);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var foreign = await other.Http.PutAsJsonAsync($"/training/plans/{scenario.Plan.ExternalId}", request, Json, Ct);

        status.Should().Be(HttpStatusCode.Conflict, body);
        body.Should().Contain("PLAN_VERSION_CONFLICT").And.NotContain("TRAINING_SESSIONS_LOCKED");
        foreign.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Save_MovingTheStartDate_ChecksOverlapWithTheIncomingWeekCount()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, client).CreateAsync(Ct);
        var start = CurrentMonday().AddDays(14);
        var moved = EmptyPlan(coach.UserId, client.UserId, start, TrainingPlanStatus.Draft);
        await InsertAsync(moved);
        await InsertAsync(EmptyPlan(coach.UserId, client.UserId, start.AddDays(21), TrainingPlanStatus.Draft));
        await InsertAsync(EmptyPlan(coach.UserId, client.UserId, start.AddDays(14), TrainingPlanStatus.Archived));
        await InsertAsync(EmptyPlan(coach.UserId, client.UserId, start.AddDays(14), TrainingPlanStatus.Completed));

        var request = ToRequest(moved);
        request.StartDate = start.AddDays(14);
        request.Weeks.Add(new UpdateTrainingWeekRequest { WeekNumber = 2 });
        var tooLong = await coach.Http.PutAsJsonAsync($"/training/plans/{moved.ExternalId}", request, Json, Ct);
        request.Weeks.RemoveAt(1);
        var fits = await coach.Http.PutAsJsonAsync($"/training/plans/{moved.ExternalId}", request, Json, Ct);

        tooLong.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await tooLong.Content.ReadAsStringAsync(Ct)).Should().Contain("PLAN_OVERLAP");
        fits.StatusCode.Should().Be(HttpStatusCode.OK, await fits.Content.ReadAsStringAsync(Ct));
    }

    [Fact]
    public async Task Get_ReturnsClientTodayAndALockStatePerSession()
    {
        var scenario = await SeedAsync();

        var body = await scenario.Coach.Http.GetStringAsync($"/training/plans/{scenario.Plan.ExternalId}", Ct);

        using var response = JsonDocument.Parse(body);
        response.RootElement.GetProperty("clientToday").GetString()
            .Should().Be(DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd"));
        var states = response.RootElement.GetProperty("sessionLocks").EnumerateArray()
            .ToDictionary(
                entry => entry.GetProperty("sessionId").GetGuid(),
                entry => (entry.GetProperty("lockState").GetString(), entry.GetProperty("isLocked").GetBoolean()));
        states[scenario.Finished].Should().Be(("Finished", true));
        states[scenario.Live].Should().Be(("Started", true));
        states[scenario.PastFirst].Should().Be(("DayPassed", true));
        states[scenario.Open].Should().Be(("Open", false));
    }

    [Fact]
    public async Task LeftoverCoachUnlock_IsNotReportedToTheClient_AndDoesNotBlockStarting()
    {
        var scenario = await SeedAsync();
        var today = ((int)DateTime.UtcNow.DayOfWeek + 6) % 7 + 1;
        var todaySession = Session("Today", 1);
        var plan = scenario.Plan;
        plan.Weeks[1].Days[today - 1].Sessions.Add(todaySession);
        var mongo = Mongo();
        await mongo.TrainingPlans.ReplaceOneAsync(p => p.ExternalId == plan.ExternalId, plan, cancellationToken: Ct);
        await mongo.SessionLocks.InsertOneAsync(
            Lock(plan, todaySession.SessionId, LockHolder.Coach, LockType.Editing), cancellationToken: Ct);

        var todayBody = await scenario.Client.Http.GetStringAsync("/client/training/plan/today", Ct);
        var fullBody = await scenario.Client.Http.GetStringAsync($"/client/training/plans/{plan.ExternalId}", Ct);
        var started = await scenario.Client.Http.PostAsJsonAsync(
            "/client/training/logs", new { PlanId = plan.ExternalId, todaySession.SessionId }, Ct);
        using var log = JsonDocument.Parse(await started.Content.ReadAsStringAsync(Ct));
        var goLive = await scenario.Client.Http.PostAsJsonAsync(
            $"/client/training/logs/{log.RootElement.GetProperty("logId").GetGuid()}/go-live", new { }, Ct);

        todayBody.Should().Contain(todaySession.SessionId.ToString()).And.NotContain("Editing");
        fullBody.Should().NotContain("Editing");
        goLive.StatusCode.Should().Be(HttpStatusCode.OK, await goLive.Content.ReadAsStringAsync(Ct));
    }

    // ── fixtures ─────────────────────────────────────────────────────────────

    private sealed record Scenario(
        Actor Coach,
        Actor Client,
        TrainingPlan Plan,
        Guid Finished,
        Guid Partial,
        Guid Standalone,
        Guid Live,
        Guid Open,
        Guid PastFirst,
        Guid PastSecond);

    private async Task<Scenario> SeedAsync()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, client).CreateAsync(Ct);
        await PinToUtcAsync(client);

        var finished = Session("Finished", 1);
        var partial = Session("Partial", 1);
        partial.Workouts[0].Exercises.Add(Exercise(2));
        var standalone = Session("Standalone", 1);
        standalone.StandaloneExercises.Add(Exercise(2));
        var live = Session("Live", 1);
        var open = Session("Open", 1);
        var pastFirst = Session("Past first", 1);
        var pastSecond = Session("Past second", 3);

        var start = CurrentMonday().AddDays(-7);
        var plan = EmptyPlan(coach.UserId, client.UserId, start, TrainingPlanStatus.Active);
        plan.Weeks =
        [
            Week(1, TrainingPlanTestHelpers.MaterializeDays((1, pastFirst), (1, pastSecond))),
            Week(2, TrainingPlanTestHelpers.MaterializeDays()),
            Week(3, TrainingPlanTestHelpers.MaterializeDays(
                (1, finished), (2, partial), (3, standalone), (4, live), (5, open)))
        ];
        plan.Weeks[0].Days[0].Note = "day note";
        await InsertAsync(plan);

        var mongo = Mongo();
        await mongo.SessionExecutions.InsertManyAsync(
        [
            Execution(plan, finished, start.AddDays(14), e => e.Status = SessionExecutionStatus.Completed),
            Execution(plan, partial, start.AddDays(15),
                e => e.CompletedExerciseInstanceIds = [partial.Workouts[0].Exercises[0].ExerciseId]),
            Execution(plan, standalone, start.AddDays(16),
                e => e.CompletedExerciseInstanceIds = [standalone.StandaloneExercises[0].ExerciseId])
        ], cancellationToken: Ct);
        await mongo.SessionLocks.InsertOneAsync(
            Lock(plan, live.SessionId, LockHolder.Client, LockType.Live), cancellationToken: Ct);

        return new Scenario(
            coach, client, plan, finished.SessionId, partial.SessionId, standalone.SessionId,
            live.SessionId, open.SessionId, pastFirst.SessionId, pastSecond.SessionId);
    }

    // The dates here are built from the UTC day, while the endpoints use the client's local day.
    private async Task PinToUtcAsync(Actor client)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Users
            .Where(u => u.Id == client.UserId)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.TimeZone, "UTC"), Ct);
    }

    private static DateTime CurrentMonday()
    {
        var today = DateTime.UtcNow.Date;
        return DateTime.SpecifyKind(today.AddDays(-(((int)today.DayOfWeek + 6) % 7)), DateTimeKind.Utc);
    }

    private static TrainingPlan EmptyPlan(Guid trainerId, Guid clientId, DateTime start, TrainingPlanStatus status) => new()
    {
        ExternalId = Guid.NewGuid(),
        TrainerId = trainerId,
        ClientId = clientId,
        Name = "Plan",
        Status = status,
        StartDate = start,
        Version = 1,
        DateCreated = DateTime.UtcNow,
        Weeks = [new TrainingWeek { WeekNumber = 1, Days = TrainingPlanTestHelpers.MaterializeDays() }]
    };

    private static TrainingWeek Week(int number, List<TrainingDay> days) => new()
    {
        WeekNumber = number,
        Status = WeekStatus.Published,
        DatePublished = DateTime.UtcNow.AddDays(-7),
        Days = days
    };

    private static TrainingSession Session(string name, int order) => new()
    {
        SessionId = Guid.NewGuid(),
        Name = name,
        Order = order,
        Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Order = 1, Name = "Main", Exercises = [Exercise(1)] }]
    };

    private static SessionExercise Exercise(int order) => new()
    {
        ExerciseId = Guid.NewGuid(),
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Squat",
        Order = order,
        Sets = [new ExerciseSet { SetNumber = 1, Reps = 5 }]
    };

    private static SessionExecution Execution(
        TrainingPlan plan, TrainingSession session, DateTime date, Action<SessionExecution> configure)
    {
        var execution = new SessionExecution
        {
            ExternalId = Guid.NewGuid(),
            ClientId = plan.ClientId,
            PlanId = plan.ExternalId,
            SessionId = session.SessionId,
            Date = date,
            Status = SessionExecutionStatus.Partial,
            DateCreated = DateTime.UtcNow,
            Version = 1
        };
        configure(execution);
        return execution;
    }

    private static SessionLock Lock(TrainingPlan plan, Guid sessionId, LockHolder holder, LockType type) => new()
    {
        SessionId = sessionId,
        PlanId = plan.ExternalId,
        ClientId = plan.ClientId,
        TrainerId = plan.TrainerId,
        Holder = holder,
        Type = type,
        AcquiredAt = DateTime.UtcNow,
        ExpiresAt = DateTime.UtcNow.AddHours(2)
    };

    private static UpdateSessionRequest NewSession(int day, string name) => new()
    {
        DayOfWeek = day,
        Name = name,
        Order = 1,
        StandaloneExercises = [ToRequest(Exercise(1))]
    };

    private static UpdateSessionRequest Find(UpdateTrainingWeekRequest week, Guid sessionId) =>
        week.Sessions.Single(s => s.SessionId == sessionId);

    private static UpdateTrainingPlanRequest ToRequest(TrainingPlan plan) => new()
    {
        PlanId = plan.ExternalId,
        Name = plan.Name,
        Version = plan.Version,
        StartDate = plan.StartDate,
        Weeks = plan.Weeks.Select(week => new UpdateTrainingWeekRequest
        {
            WeekNumber = week.WeekNumber,
            Note = week.Note,
            DayNotes = week.Days.Where(d => d.Note is not null).ToDictionary(d => d.DayOfWeek, d => d.Note!),
            Sessions = week.Days.SelectMany(day => day.Sessions.Select(session => new UpdateSessionRequest
            {
                SessionId = session.SessionId,
                DayOfWeek = day.DayOfWeek,
                Name = session.Name,
                Order = session.Order,
                Notes = session.Notes,
                Workouts = session.Workouts.Select(workout => new UpdateTrainingWorkoutRequest
                {
                    WorkoutId = workout.WorkoutId,
                    Order = workout.Order,
                    Name = workout.Name,
                    Notes = workout.Notes,
                    Exercises = workout.Exercises.Select(ToRequest).ToList()
                }).ToList(),
                StandaloneExercises = session.StandaloneExercises.Select(ToRequest).ToList()
            })).ToList()
        }).ToList()
    };

    private static UpdateSessionExerciseRequest ToRequest(SessionExercise exercise) => new()
    {
        ExerciseId = exercise.ExerciseId,
        ExerciseExternalId = exercise.ExerciseExternalId,
        ExerciseName = exercise.ExerciseName,
        Order = exercise.Order,
        MovementType = exercise.MovementType,
        Sets = exercise.Sets.Select(set => new UpdateExerciseSetRequest { SetNumber = set.SetNumber, Reps = set.Reps }).ToList()
    };

    private static async Task<(HttpStatusCode Status, string Body)> PutAsync(Scenario scenario, UpdateTrainingPlanRequest request)
    {
        var response = await scenario.Coach.Http.PutAsJsonAsync(
            $"/training/plans/{scenario.Plan.ExternalId}", request, Json, Ct);

        return (response.StatusCode, await response.Content.ReadAsStringAsync(Ct));
    }

    private IMongoContext Mongo() => factory.Services.GetRequiredService<IMongoContext>();

    private Task InsertAsync(TrainingPlan plan) => Mongo().TrainingPlans.InsertOneAsync(plan, cancellationToken: Ct);

    private Task<TrainingPlan> ReadAsync(Guid planId) =>
        Mongo().TrainingPlans.Find(p => p.ExternalId == planId).SingleAsync(Ct);

    private async Task<string> ReadRawAsync(Guid planId) => (await ReadAsync(planId)).ToJson();
}
