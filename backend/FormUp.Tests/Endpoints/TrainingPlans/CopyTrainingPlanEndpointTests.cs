using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests for copying a training plan.
/// </summary>
[Collection(TestCollection.Name)]
public class CopyTrainingPlanEndpointTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateTime Start => TrainingPlanSeeds.CurrentMonday().AddDays(14);

    [Fact]
    public async Task Copy_PublishedPlanWithResults_CopiesAllContentAsAFreshDraft()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var source = FullPlan(coach, client);
        await TrainingPlanSeeds.InsertAsync(factory, source);
        var session = source.Weeks[0].Days[0].Sessions[0];
        var mongo = TrainingPlanSeeds.Mongo(factory);
        await mongo.SessionExecutions.InsertOneAsync(
            TrainingPlanSeeds.Execution(source, session), cancellationToken: Ct);
        await mongo.SessionLocks.InsertOneAsync(new SessionLock
        {
            SessionId = session.SessionId,
            PlanId = source.ExternalId,
            ClientId = client.UserId,
            TrainerId = coach.UserId,
            Holder = LockHolder.Client,
            Type = LockType.Live,
            AcquiredAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddHours(2)
        }, cancellationToken: Ct);
        var before = await TrainingPlanSeeds.RawAsync(factory, source.ExternalId);
        var newStart = Start.AddDays(70);

        var response = await CopyAsync(coach, source.ExternalId, client.PublicId, newStart, "Copied");

        var body = await response.Content.ReadAsStringAsync(Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created, body);
        using var json = JsonDocument.Parse(body);
        json.RootElement.GetProperty("clientId").GetGuid().Should().Be(client.PublicId);
        json.RootElement.GetProperty("name").GetString().Should().Be("Copied");
        json.RootElement.GetProperty("status").GetString().Should().Be("Draft");
        var copy = (await TrainingPlanSeeds.FindAsync(factory, json.RootElement.GetProperty("planId").GetGuid()))!;

        copy.ClientId.Should().Be(client.UserId);
        copy.TrainerId.Should().Be(coach.UserId);
        copy.Status.Should().Be(TrainingPlanStatus.Draft);
        copy.Version.Should().Be(1);
        copy.StartDate.Should().Be(newStart);
        copy.Description.Should().Be(source.Description);
        copy.Difficulty.Should().Be(source.Difficulty);
        copy.TrainingDays.Should().Equal(source.TrainingDays);
        copy.Goal.Should().Be(source.Goal);
        copy.TargetWeightKg.Should().Be(source.TargetWeightKg);
        copy.SourceTemplateId.Should().Be(source.SourceTemplateId);
        copy.QuestionnaireResponseId.Should().BeNull();
        copy.DateCompleted.Should().BeNull();
        copy.DateUpdated.Should().BeNull();
        copy.Weeks.Should().OnlyContain(w => w.Status == WeekStatus.Draft && w.DatePublished == null);
        InstanceIds(copy).Should().OnlyHaveUniqueItems().And.NotIntersectWith(InstanceIds(source));
        (await TrainingPlanSeeds.RawAsync(factory, source.ExternalId)).Should().Be(before);
        Content(copy).Should().Be(Content(source));

        var newSessionIds = copy.Weeks.SelectMany(w => w.Days).SelectMany(d => d.Sessions)
            .Select(s => (Guid?)s.SessionId).ToList();
        (await mongo.SessionExecutions.CountDocumentsAsync(
            Builders<SessionExecution>.Filter.In(e => e.SessionId, newSessionIds), cancellationToken: Ct)).Should().Be(0);
        (await mongo.SessionLocks.CountDocumentsAsync(
            Builders<SessionLock>.Filter.Eq(l => l.PlanId, copy.ExternalId), cancellationToken: Ct)).Should().Be(0);
    }

    [Fact]
    public async Task Copy_ToAnotherClient_DropsTheTargetWeightAndKeepsTheName()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var target = await TrainingPlanSeeds.LinkedClientAsync(factory, coach);
        var source = FullPlan(coach, client);
        await TrainingPlanSeeds.InsertAsync(factory, source);

        var response = await CopyAsync(coach, source.ExternalId, target.PublicId, Start);

        var body = await response.Content.ReadAsStringAsync(Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created, body);
        using var json = JsonDocument.Parse(body);
        var copy = (await TrainingPlanSeeds.FindAsync(factory, json.RootElement.GetProperty("planId").GetGuid()))!;
        copy.ClientId.Should().Be(target.UserId);
        copy.Name.Should().Be(source.Name);
        copy.TargetWeightKg.Should().BeNull();
    }

    [Fact]
    public async Task Copy_WithoutAccessToSourceOrTarget_Returns404AndStoresNothing()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var hidden = await TrainingPlanSeeds.LinkedClientAsync(factory, coach, link => link.CanViewTrainingPlans(false));
        var visible = TrainingPlanSeeds.Plan(coach, client, Start, WeekStatus.Draft);
        var hiddenSource = TrainingPlanSeeds.Plan(coach, hidden, Start, WeekStatus.Draft);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        await TestActors.Link(factory, other, client).CreateAsync(Ct);
        await TrainingPlanSeeds.InsertAsync(factory, visible);
        await TrainingPlanSeeds.InsertAsync(factory, hiddenSource);

        (await CopyAsync(coach, hiddenSource.ExternalId, client.PublicId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await CopyAsync(coach, visible.ExternalId, hidden.PublicId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await CopyAsync(other, visible.ExternalId, client.PublicId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await CountPlansAsync(coach)).Should().Be(2);
        (await CountPlansAsync(other)).Should().Be(0);
    }

    [Fact]
    public async Task Copy_IntoAnOccupiedWindow_Returns409PlanOverlap()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var source = TrainingPlanSeeds.Plan(coach, client, Start, WeekStatus.Draft);
        await TrainingPlanSeeds.InsertAsync(factory, source);

        var response = await CopyAsync(coach, source.ExternalId, client.PublicId, Start);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("PLAN_OVERLAP");
        (await CountPlansAsync(coach)).Should().Be(1);
    }

    private static Task<HttpResponseMessage> CopyAsync(
        Actor coach, Guid planId, Guid clientPublicId, DateTime? startDate = null, string? name = null) =>
        coach.Http.PostAsJsonAsync(
            $"/training/plans/{planId}/copy", new { ClientId = clientPublicId, Name = name, StartDate = startDate }, Ct);

    private Task<long> CountPlansAsync(Actor coach) =>
        TrainingPlanSeeds.Mongo(factory).TrainingPlans.CountDocumentsAsync(
            Builders<TrainingPlan>.Filter.Eq(p => p.TrainerId, coach.UserId), cancellationToken: Ct);

    private static List<Guid> InstanceIds(TrainingPlan plan)
    {
        var sessions = plan.Weeks.SelectMany(w => w.Days).SelectMany(d => d.Sessions).ToList();

        return sessions.Select(s => s.SessionId)
            .Concat(sessions.SelectMany(s => s.Workouts).Select(w => w.WorkoutId))
            .Concat(sessions.SelectMany(s => s.AllExercises).Select(e => e.ExerciseId))
            .ToList();
    }

    /// <summary>The week tree with everything a copy is allowed to change blanked out. Mutates the plan.</summary>
    private static string Content(TrainingPlan plan)
    {
        foreach (var week in plan.Weeks)
        {
            week.Status = WeekStatus.Draft;
            week.DatePublished = null;

            foreach (var session in week.Days.SelectMany(d => d.Sessions))
            {
                session.SessionId = Guid.Empty;
                session.Workouts.ForEach(workout => workout.WorkoutId = Guid.Empty);

                foreach (var exercise in session.AllExercises)
                {
                    exercise.ExerciseId = Guid.Empty;
                }
            }
        }

        return new TrainingPlan { Weeks = plan.Weeks }.ToJson();
    }

    private static TrainingPlan FullPlan(Actor coach, Actor client)
    {
        static WodConfig Config() => new()
        {
            TimeCapSeconds = 600,
            IntervalSeconds = 60,
            TotalRounds = 4,
            WorkSeconds = 40,
            RestSeconds = 20,
            Scoring = WorkoutScoring.RoundsAndReps,
            RestBetweenRoundsSeconds = 90
        };

        static SessionExercise Exercise(int order) => new()
        {
            ExerciseId = Guid.NewGuid(),
            ExerciseExternalId = Guid.NewGuid(),
            ExerciseName = "Squat",
            Order = order,
            Notes = "exercise note",
            RestSeconds = 60,
            MovementType = MovementType.Reps,
            Format = WorkoutFormat.EMOM,
            FormatConfig = Config(),
            Slots = [1, 3],
            SupersetGroup = 2,
            Goal = "exercise goal",
            Sets =
            [
                new ExerciseSet
                {
                    SetNumber = 1,
                    Type = SetType.Warmup,
                    Reps = 5,
                    RepsMax = 8,
                    WeightKg = 80.5m,
                    DurationSeconds = 30,
                    Rpe = 7.5m,
                    DistanceMeters = 100m,
                    RestSeconds = 45
                }
            ]
        };

        var plan = TrainingPlanSeeds.Plan(coach, client, Start, WeekStatus.Published, WeekStatus.Published);
        plan.Description = "description";
        plan.Difficulty = ExerciseDifficulty.Advanced;
        plan.TrainingDays = [1, 3, 5];
        plan.Goal = PrimaryGoal.LoseFat;
        plan.TargetWeightKg = 72.5m;
        plan.SourceTemplateId = Guid.NewGuid();
        plan.QuestionnaireResponseId = Guid.NewGuid();
        plan.DateCompleted = DateTime.UtcNow;
        plan.DateUpdated = DateTime.UtcNow;
        plan.Weeks[0].Note = "week note";
        plan.Weeks[0].Days[0].Note = "day note";

        var session = plan.Weeks[0].Days[0].Sessions[0];
        session.Notes = "session note";
        session.Format = WorkoutFormat.AMRAP;
        session.FormatConfig = Config();
        session.SourceSessionTemplateId = Guid.NewGuid();
        session.StandaloneExercises = [Exercise(2)];
        session.Workouts =
        [
            new TrainingWorkout
            {
                WorkoutId = Guid.NewGuid(),
                Order = 1,
                Name = "Workout",
                Format = WorkoutFormat.Tabata,
                FormatConfig = Config(),
                Notes = "workout note",
                Exercises = [Exercise(1)]
            }
        ];

        return plan;
    }
}
