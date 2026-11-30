using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;

namespace FormUp.Tests.Endpoints.Trainers;

/// <summary>
/// Real-database tests (PostgreSQL and MongoDB, so the Mongo filters are exercised) for what a coach
/// may read of a client's history: everything written after the pair was first linked, and the data from
/// before only when the client shares it. The mock Mongo ignores filters, so none of this can be proven there.
/// </summary>
[Collection(TestCollection.Name)]
public class ClientHistorySharingIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record MeasurementsBody(List<MeasurementItem> Items);

    private sealed record MeasurementItem(decimal? WeightKg);

    private sealed record TimelineBody(List<TimelineItem> Items);

    private sealed record TimelineItem(string Id, string Type);

    private sealed record ProgressBody(List<ProgressPoint> DataPoints);

    private sealed record ProgressPoint(decimal? BestWeightKg);

    /// <summary>A coach, a client and their link, whose first activation was five days ago.</summary>
    private sealed record World(Actor Coach, Actor Client, long LinkId, DateTime LinkStart)
    {
        /// <summary>A write time before the pair was first linked.</summary>
        public DateTime BeforeLink => LinkStart.AddDays(-3);

        /// <summary>A write time after the pair was first linked.</summary>
        public DateTime AfterLink => LinkStart.AddDays(2);
    }

    private async Task<World> CreateWorldAsync(bool shares, bool trainer = true)
    {
        var coach = trainer
            ? await TestActors.Trainer(factory).WithPayments().CreateAsync(Ct)
            : await TestActors.Nutritionist(factory).WithPayments().CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        var linkStart = DateTime.UtcNow.AddDays(-5);
        var linkId = await TestActors.Link(factory, coach, client)
            .SharingHistory(shares)
            .WithFirstActivatedAtUtc(linkStart)
            .WithActivatedAtUtc(linkStart)
            .CreateAsync(Ct);

        return new World(coach, client, linkId, linkStart);
    }

    /// <summary>Adds a measurement and backdates its server write time (the context stamps new rows with "now").</summary>
    private async Task AddMeasurementAsync(World world, decimal weightKg, DateTime writtenAt)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var measurement = new BodyMeasurement
        {
            PublicId = Guid.NewGuid(),
            ClientProfileId = world.Client.ProfileId,
            MeasuredAt = writtenAt,
            WeightKg = weightKg,
        };
        db.BodyMeasurements.Add(measurement);
        await db.SaveChangesAsync(Ct);
        await db.BodyMeasurements
            .Where(m => m.Id == measurement.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.DateCreated, writtenAt), Ct);
    }

    private async Task<Guid> AddExecutionAsync(
        World world, DateTime writtenAt, decimal weightKg, Guid? planId = null, Guid? exerciseId = null)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var startedAt = writtenAt;
        var execution = new SessionExecution
        {
            Id = ObjectId.GenerateNewId(),
            ExternalId = Guid.NewGuid(),
            ClientId = world.Client.UserId,
            PlanId = planId,
            Date = SessionExecution.ToCompletionDateUtc(startedAt),
            Status = SessionExecutionStatus.Completed,
            Performance = new SessionExecutionPerformance
            {
                StartedAt = startedAt,
                CompletedAt = startedAt.AddHours(1),
                Workouts =
                [
                    new LoggedWorkout
                    {
                        WorkoutId = Guid.NewGuid(),
                        Name = "Main",
                        Exercises =
                        [
                            new WorkoutExercise
                            {
                                ExerciseExternalId = exerciseId ?? Guid.NewGuid(),
                                ExerciseName = "Deadlift",
                                Sets = [new WorkoutSet { SetNumber = 1, WeightKg = weightKg, Reps = 5 }],
                            },
                        ],
                    },
                ],
            },
            DateCreated = writtenAt,
            Version = 1,
        };
        await mongo.SessionExecutions.InsertOneAsync(execution, cancellationToken: Ct);

        return execution.ExternalId;
    }

    private async Task AddTrainingPlanAsync(World world, Guid planId)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.TrainingPlans.InsertOneAsync(new TrainingPlan
        {
            Id = ObjectId.GenerateNewId(),
            ExternalId = planId,
            ClientId = world.Client.UserId,
            TrainerId = world.Coach.UserId,
        }, cancellationToken: Ct);
    }

    private async Task<List<decimal?>> ReadMeasurementWeightsAsync(World world)
    {
        var response = await world.Coach.Http.GetAsync($"/trainer/clients/{world.Client.PublicId}/measurements", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<MeasurementsBody>(cancellationToken: Ct);

        return body!.Items.Select(item => item.WeightKg).ToList();
    }

    private async Task<List<TimelineItem>> ReadTimelineAsync(World world)
    {
        var response = await world.Coach.Http.GetAsync($"/trainer/clients/{world.Client.PublicId}/timeline?limit=100", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        return (await response.Content.ReadFromJsonAsync<TimelineBody>(cancellationToken: Ct))!.Items;
    }

    private async Task<List<decimal?>> ReadProgressAsync(World world, Guid exerciseId)
    {
        var response = await world.Coach.Http.GetAsync(
            $"/training/clients/{world.Client.PublicId}/progress/{exerciseId}", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        return (await response.Content.ReadFromJsonAsync<ProgressBody>(cancellationToken: Ct))!
            .DataPoints.Select(point => point.BestWeightKg).ToList();
    }

    // ── measurements ──────────────────────────────────────────────────────────

    [Fact]
    public async Task Measurements_HistoryNotShared_OnlyRowsWrittenAfterTheLinkAreReturned()
    {
        var world = await CreateWorldAsync(shares: false);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);
        await AddMeasurementAsync(world, 80m, world.AfterLink);

        (await ReadMeasurementWeightsAsync(world)).Should().BeEquivalentTo([80m]);
    }

    [Fact]
    public async Task Measurements_HistoryShared_RowsFromBeforeTheLinkAreReturnedToo()
    {
        var world = await CreateWorldAsync(shares: true);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);
        await AddMeasurementAsync(world, 80m, world.AfterLink);

        (await ReadMeasurementWeightsAsync(world)).Should().BeEquivalentTo([90m, 80m]);
    }

    [Fact]
    public async Task Measurements_ReturningClientOfTheSameCoach_KeepsTheEarlierCollaborationVisible()
    {
        // The link row is reused on a re-link: ActivatedAtUtc moves to the new collaboration, the first
        // activation does not, so data from the earlier collaboration still counts as "after the link".
        var world = await CreateWorldAsync(shares: false);
        await AddMeasurementAsync(world, 85m, world.AfterLink);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.ClientProfessionalLinks
                .Where(l => l.Id == world.LinkId)
                .ExecuteUpdateAsync(set => set.SetProperty(l => l.ActivatedAtUtc, DateTime.UtcNow), Ct);
        }

        (await ReadMeasurementWeightsAsync(world)).Should().BeEquivalentTo([85m]);
    }

    // ── timeline ──────────────────────────────────────────────────────────────

    [Fact]
    public async Task Timeline_HistoryNotShared_HidesMeasurementWorkoutAndRecordFromBeforeTheLink()
    {
        var world = await CreateWorldAsync(shares: false);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);
        await AddMeasurementAsync(world, 80m, world.AfterLink);
        var oldWorkout = await AddExecutionAsync(world, world.BeforeLink, 100m);
        var newWorkout = await AddExecutionAsync(world, world.AfterLink, 110m);
        var oldRecord = await AddRecordAsync(world, world.BeforeLink);
        var newRecord = await AddRecordAsync(world, world.AfterLink);

        var items = await ReadTimelineAsync(world);

        items.Where(item => item.Type == "measurement").Should().ContainSingle();
        items.Select(item => item.Id).Should().Contain($"workout:{newWorkout}").And.NotContain($"workout:{oldWorkout}");
        items.Select(item => item.Id).Should().Contain($"personal_record:{newRecord}")
            .And.NotContain($"personal_record:{oldRecord}");
    }

    [Fact]
    public async Task Timeline_HistoryShared_ShowsMeasurementWorkoutAndRecordFromBeforeTheLink()
    {
        var world = await CreateWorldAsync(shares: true);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);
        var oldWorkout = await AddExecutionAsync(world, world.BeforeLink, 100m);
        var oldRecord = await AddRecordAsync(world, world.BeforeLink);

        var items = await ReadTimelineAsync(world);

        items.Where(item => item.Type == "measurement").Should().ContainSingle();
        items.Select(item => item.Id).Should().Contain($"workout:{oldWorkout}").And.Contain($"personal_record:{oldRecord}");
    }

    [Fact]
    public async Task Timeline_WorkoutOnTheCoachsOwnPlanFromBeforeTheCutoff_StaysVisibleWhenNotShared()
    {
        var world = await CreateWorldAsync(shares: false);
        var planId = Guid.NewGuid();
        await AddTrainingPlanAsync(world, planId);
        var ownPlanWorkout = await AddExecutionAsync(world, world.BeforeLink, 100m, planId);
        var foreignPlanWorkout = await AddExecutionAsync(world, world.BeforeLink, 100m, Guid.NewGuid());

        var ids = (await ReadTimelineAsync(world)).Select(item => item.Id).ToList();

        ids.Should().Contain($"workout:{ownPlanWorkout}").And.NotContain($"workout:{foreignPlanWorkout}");
    }

    private async Task<Guid> AddRecordAsync(World world, DateTime writtenAt)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var record = new PersonalRecord
        {
            Id = ObjectId.GenerateNewId(),
            ExternalId = Guid.NewGuid(),
            ClientId = world.Client.UserId,
            ExerciseExternalId = Guid.NewGuid(),
            ExerciseName = "Squat",
            WeightKg = 120m,
            Reps = 3,
            AchievedAt = DateTime.UtcNow.AddDays(-4),
            WorkoutLogId = Guid.NewGuid(),
            SetNumber = 1,
            DateCreated = writtenAt,
        };
        await mongo.PersonalRecords.InsertOneAsync(record, cancellationToken: Ct);

        return record.ExternalId;
    }

    // ── exercise progress ─────────────────────────────────────────────────────

    [Fact]
    public async Task ExerciseProgress_HistoryNotShared_OnlyExecutionsWrittenAfterTheLinkAreReturned()
    {
        var world = await CreateWorldAsync(shares: false);
        var exerciseId = Guid.NewGuid();
        await AddExecutionAsync(world, world.BeforeLink, 100m, exerciseId: exerciseId);
        await AddExecutionAsync(world, world.AfterLink, 110m, exerciseId: exerciseId);

        (await ReadProgressAsync(world, exerciseId)).Should().BeEquivalentTo([110m]);
    }

    [Fact]
    public async Task ExerciseProgress_HistoryShared_ReturnsExecutionsFromBeforeTheLinkToo()
    {
        var world = await CreateWorldAsync(shares: true);
        var exerciseId = Guid.NewGuid();
        await AddExecutionAsync(world, world.BeforeLink, 100m, exerciseId: exerciseId);
        await AddExecutionAsync(world, world.AfterLink, 110m, exerciseId: exerciseId);

        (await ReadProgressAsync(world, exerciseId)).Should().BeEquivalentTo([100m, 110m]);
    }

    [Fact]
    public async Task ExerciseProgress_ExecutionOnTheCoachsOwnPlanFromBeforeTheCutoff_StaysVisibleWhenNotShared()
    {
        var world = await CreateWorldAsync(shares: false);
        var planId = Guid.NewGuid();
        var exerciseId = Guid.NewGuid();
        await AddTrainingPlanAsync(world, planId);
        await AddExecutionAsync(world, world.BeforeLink, 100m, planId, exerciseId);
        await AddExecutionAsync(world, world.BeforeLink, 95m, Guid.NewGuid(), exerciseId);

        (await ReadProgressAsync(world, exerciseId)).Should().BeEquivalentTo([100m]);
    }

    // ── meal logs (average macros) ────────────────────────────────────────────

    private async Task AddMealLogAsync(World world, DateTime day, decimal kcal, Guid planId)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var itemId = Guid.NewGuid();
        await mongo.MealLogs.InsertOneAsync(new MealLog
        {
            Id = ObjectId.GenerateNewId(),
            ClientId = world.Client.UserId,
            PlanId = planId,
            MealId = Guid.NewGuid(),
            LogDate = day.Date,
            EatenAt = day.Date.AddHours(12),
            EatenItemIds = [itemId],
            EatenSnapshot = [new EatenMealItem { ItemId = itemId, Kcal = kcal }],
        }, cancellationToken: Ct);
    }

    private async Task<decimal> AverageKcalAsync(World world, bool coachSeesOwnPlans = true)
    {
        using var scope = factory.Services.CreateScope();
        var compliance = scope.ServiceProvider.GetRequiredService<IComplianceService>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var window = await ClientHistoryWindow.ResolveAsync(db, world.Coach.UserId, world.Client.ProfileId, Ct);
        var totals = await compliance.CalculateAverageMacrosAsync(
            world.Client.UserId, DateTime.UtcNow.AddDays(-12), DateTime.UtcNow, Ct,
            window, coachSeesOwnPlans ? world.Coach.UserId : null);

        return totals.Kcal;
    }

    [Fact]
    public async Task AverageMacros_HistoryNotShared_LeavesOutLogsFromBeforeTheLink()
    {
        var world = await CreateWorldAsync(shares: false);
        await AddMealLogAsync(world, world.BeforeLink, 1000m, Guid.NewGuid());
        await AddMealLogAsync(world, world.AfterLink, 500m, Guid.NewGuid());

        (await AverageKcalAsync(world)).Should().Be(500m);
    }

    [Fact]
    public async Task AverageMacros_HistoryShared_CountsLogsFromBeforeTheLink()
    {
        var world = await CreateWorldAsync(shares: true);
        await AddMealLogAsync(world, world.BeforeLink, 1000m, Guid.NewGuid());
        await AddMealLogAsync(world, world.AfterLink, 500m, Guid.NewGuid());

        (await AverageKcalAsync(world)).Should().Be(750m);
    }

    [Fact]
    public async Task AverageMacros_LogOnTheCoachsOwnPlanFromBeforeTheCutoff_StillCounts()
    {
        var world = await CreateWorldAsync(shares: false, trainer: false);
        var ownPlanId = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.NutritionPlans.InsertOneAsync(new NutritionPlan
            {
                Id = ObjectId.GenerateNewId(),
                ExternalId = ownPlanId,
                ClientId = world.Client.UserId,
                NutritionistId = world.Coach.UserId,
            }, cancellationToken: Ct);
        }
        await AddMealLogAsync(world, world.BeforeLink, 1000m, ownPlanId);
        await AddMealLogAsync(world, world.BeforeLink.AddDays(-1), 4000m, Guid.NewGuid());
        await AddMealLogAsync(world, world.AfterLink, 500m, Guid.NewGuid());

        (await AverageKcalAsync(world)).Should().Be(750m);
    }

    // ── verdict ───────────────────────────────────────────────────────────────

    private async Task<decimal?> WeightDeltaToGoalAsync(World world)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var verdicts = scope.ServiceProvider.GetRequiredService<IClientVerdictService>();
        var window = await ClientHistoryWindow.ResolveAsync(db, world.Coach.UserId, world.Client.ProfileId, Ct);
        var result = await verdicts.ComputeAsync(
            world.Client.UserId, world.Client.ProfileId, targetWeightKg: 70m,
            new LinkCapabilities(CanViewNutritionPlans: false, CanViewTrainingPlans: true), Ct,
            world.Coach.UserId, window);

        return result.WeightDeltaToGoal;
    }

    [Fact]
    public async Task Verdict_HistoryNotShared_WeightSignalIgnoresMeasurementsFromBeforeTheLink()
    {
        var world = await CreateWorldAsync(shares: false);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);

        (await WeightDeltaToGoalAsync(world)).Should().BeNull("the only measurement predates the link");

        await AddMeasurementAsync(world, 80m, world.AfterLink);

        (await WeightDeltaToGoalAsync(world)).Should().Be(10m);
    }

    [Fact]
    public async Task Verdict_HistoryShared_WeightSignalUsesTheEarlierMeasurement()
    {
        var world = await CreateWorldAsync(shares: true);
        await AddMeasurementAsync(world, 90m, world.BeforeLink);

        (await WeightDeltaToGoalAsync(world)).Should().Be(20m);
    }

    // ── the window itself ─────────────────────────────────────────────────────

    [Fact]
    public async Task Resolve_EndedLink_ShowsNothing()
    {
        var world = await CreateWorldAsync(shares: true);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.ClientProfessionalLinks
            .Where(l => l.Id == world.LinkId)
            .ExecuteUpdateAsync(set => set.SetProperty(l => l.ConnectionState, ConnectionState.Ended), Ct);

        var window = await ClientHistoryWindow.ResolveAsync(db, world.Coach.UserId, world.Client.ProfileId, Ct);

        window.Should().Be(ClientHistoryWindow.Closed);
        window.Includes(DateTime.UtcNow).Should().BeFalse();
    }

    [Fact]
    public async Task Resolve_LinkWithoutFirstActivation_FallsBackToTheRowCreationTime()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, client).CreateAsync(Ct);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var created = await db.ClientProfessionalLinks.AsNoTracking()
            .Where(l => l.ClientProfileId == client.ProfileId).Select(l => l.DateCreated).SingleAsync(Ct);

        var window = await ClientHistoryWindow.ResolveAsync(db, coach.UserId, client.ProfileId, Ct);

        window.LinkStartUtc.Should().Be(created);
        window.SharesHistory.Should().BeFalse();
    }
}
