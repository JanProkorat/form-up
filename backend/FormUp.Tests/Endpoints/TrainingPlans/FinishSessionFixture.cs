using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database world for the coach finish and result read tests: a linked trainer and client, and a plan
/// with one session holding a two-exercise strength workout, a one-exercise AMRAP and a standalone exercise.
/// </summary>
internal sealed class FinishSessionFixture
{
    internal static readonly JsonSerializerOptions Json = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly FitnessApiFactory _factory;

    private FinishSessionFixture(FitnessApiFactory factory, Actor trainer, Actor client, TrainingPlan plan)
    {
        _factory = factory;
        Trainer = trainer;
        Client = client;
        Plan = plan;
    }

    internal Actor Trainer { get; }

    internal Actor Client { get; }

    internal TrainingPlan Plan { get; }

    internal TrainingSession Session => Plan.Weeks[0].Days[0].Sessions[0];

    internal TrainingWorkout Strength => Session.Workouts[0];

    internal TrainingWorkout Amrap => Session.Workouts[1];

    internal SessionExercise Bench => Strength.Exercises[0];

    internal SessionExercise Press => Strength.Exercises[1];

    internal SessionExercise PushUp => Amrap.Exercises[0];

    internal SessionExercise Dips => Session.StandaloneExercises[0];

    internal string FinishRoute => $"/trainer/training/plans/{Plan.ExternalId}/sessions/{Session.SessionId}/finish";

    internal static async Task<FinishSessionFixture> CreateAsync(
        FitnessApiFactory factory, string? clientTimeZone = null, bool canViewTrainingPlans = true)
    {
        var ct = TestContext.Current.CancellationToken;
        var trainer = await TestActors.Trainer(factory).CreateAsync(ct);
        var client = await TestActors.Client(factory).CreateAsync(ct);
        await TestActors.Link(factory, trainer, client).CanViewTrainingPlans(canViewTrainingPlans).CreateAsync(ct);

        if (clientTimeZone is not null)
        {
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.Users.Where(u => u.Id == client.UserId)
                .ExecuteUpdateAsync(u => u.SetProperty(x => x.TimeZone, clientTimeZone), ct);
        }

        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Name = "Upper push",
            Workouts =
            [
                new TrainingWorkout
                {
                    WorkoutId = Guid.NewGuid(),
                    Order = 0,
                    Name = "Strength",
                    Exercises = [Exercise("Bench press", 45), Exercise("Overhead press", 25)]
                },
                new TrainingWorkout
                {
                    WorkoutId = Guid.NewGuid(),
                    Order = 1,
                    Name = "Conditioning",
                    Format = WorkoutFormat.AMRAP,
                    Exercises = [Exercise("Push-up", null)]
                }
            ],
            StandaloneExercises = [Exercise("Dips", null)]
        };

        var plan = TrainingPlanTestHelpers.CreatePlanWithSession(session, clientId: client.UserId, trainerId: trainer.UserId);
        await factory.Services.GetRequiredService<IMongoContext>().TrainingPlans.InsertOneAsync(plan, cancellationToken: ct);

        return new FinishSessionFixture(factory, trainer, client, plan);
    }

    internal async Task<SessionExecution> SeedAsync(
        DateTime date,
        DateTime? created = null,
        SessionExecutionPerformance? performance = null,
        IEnumerable<Guid>? ticked = null,
        SessionExecutionStatus status = SessionExecutionStatus.Partial,
        Guid? sessionId = null,
        DateTime? updated = null)
    {
        var execution = new SessionExecution
        {
            ExternalId = Guid.NewGuid(),
            ClientId = Client.UserId,
            PlanId = Plan.ExternalId,
            SessionId = sessionId ?? Session.SessionId,
            Date = DateTime.SpecifyKind(date.Date, DateTimeKind.Utc),
            Status = status,
            CompletedExerciseInstanceIds = ticked?.ToList() ?? [],
            Performance = performance,
            DateCreated = created ?? date,
            DateUpdated = updated
        };

        await _factory.Services.GetRequiredService<IMongoContext>().SessionExecutions
            .InsertOneAsync(execution, cancellationToken: TestContext.Current.CancellationToken);

        return execution;
    }

    internal async Task<List<SessionExecution>> LoadExecutionsAsync() =>
        await _factory.Services.GetRequiredService<IMongoContext>().SessionExecutions
            .Find(e => e.SessionId == Session.SessionId)
            .ToListAsync(TestContext.Current.CancellationToken);

    internal Task<HttpResponseMessage> FinishAsync(object? body = null) =>
        Trainer.Http.PostAsJsonAsync(FinishRoute, body ?? new { }, TestContext.Current.CancellationToken);

    /// <summary>A logged exercise with one set per entry of <paramref name="completedAt"/>.</summary>
    internal static WorkoutExercise Logged(SessionExercise placement, decimal? weight, params DateTime?[] completedAt) => new()
    {
        ExerciseExternalId = placement.ExerciseExternalId,
        ExerciseName = placement.ExerciseName,
        Sets = completedAt
            .Select((at, index) => new WorkoutSet { SetNumber = index + 1, Reps = 5, WeightKg = weight, CompletedAt = at })
            .ToList()
    };

    private static SessionExercise Exercise(string name, decimal? weight) => new()
    {
        ExerciseId = Guid.NewGuid(),
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = name,
        Sets =
        [
            new ExerciseSet { SetNumber = 1, Reps = 5, WeightKg = weight },
            new ExerciseSet { SetNumber = 2, Reps = 5, WeightKg = weight }
        ]
    };
}
