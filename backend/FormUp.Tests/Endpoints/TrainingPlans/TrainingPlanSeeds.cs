using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database seeding shared by the training plan action tests.
/// </summary>
internal static class TrainingPlanSeeds
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public static DateTime CurrentMonday()
    {
        var today = DateTime.UtcNow.Date;
        return DateTime.SpecifyKind(today.AddDays(-(((int)today.DayOfWeek + 6) % 7)), DateTimeKind.Utc);
    }

    public static async Task<(Actor Coach, Actor Client)> LinkedPairAsync(
        FitnessApiFactory factory, Action<LinkBuilder>? configureLink = null)
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await LinkedClientAsync(factory, coach, configureLink);
        return (coach, client);
    }

    public static async Task<Actor> LinkedClientAsync(
        FitnessApiFactory factory, Actor coach, Action<LinkBuilder>? configureLink = null)
    {
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        var link = TestActors.Link(factory, coach, client);
        configureLink?.Invoke(link);
        await link.CreateAsync(Ct);
        return client;
    }

    /// <summary>A plan with one week per status, each with one session on Monday.</summary>
    public static TrainingPlan Plan(Actor coach, Actor client, DateTime start, params WeekStatus[] weeks) => new()
    {
        ExternalId = Guid.NewGuid(),
        TrainerId = coach.UserId,
        ClientId = client.UserId,
        Name = "Plan",
        Status = weeks.Contains(WeekStatus.Published) ? TrainingPlanStatus.Active : TrainingPlanStatus.Draft,
        StartDate = start,
        Version = 1,
        DateCreated = DateTime.UtcNow,
        Weeks = weeks.Select((status, index) => new TrainingWeek
        {
            WeekNumber = index + 1,
            Status = status,
            DatePublished = status == WeekStatus.Published ? DateTime.UtcNow.AddDays(-1) : null,
            Days = TrainingPlanTestHelpers.MaterializeDays((1, Session()))
        }).ToList()
    };

    public static TrainingSession Session() => new()
    {
        SessionId = Guid.NewGuid(),
        Name = "Session",
        Order = 1,
        StandaloneExercises =
        [
            new SessionExercise
            {
                ExerciseId = Guid.NewGuid(),
                ExerciseExternalId = Guid.NewGuid(),
                ExerciseName = "Squat",
                Order = 1,
                Sets = [new ExerciseSet { SetNumber = 1, Reps = 5 }]
            }
        ]
    };

    /// <summary>A record showing the client did part of the session.</summary>
    public static SessionExecution Execution(TrainingPlan plan, TrainingSession session) => new()
    {
        ExternalId = Guid.NewGuid(),
        ClientId = plan.ClientId,
        PlanId = plan.ExternalId,
        SessionId = session.SessionId,
        Date = DateTime.UtcNow.Date,
        Status = SessionExecutionStatus.Partial,
        CompletedExerciseInstanceIds = [session.StandaloneExercises[0].ExerciseId],
        DateCreated = DateTime.UtcNow,
        Version = 1
    };

    public static TrainingSession FirstSession(this TrainingPlan plan, int weekNumber) =>
        plan.Weeks[weekNumber - 1].Days[0].Sessions[0];

    public static IMongoContext Mongo(FitnessApiFactory factory) =>
        factory.Services.GetRequiredService<IMongoContext>();

    public static Task InsertAsync(FitnessApiFactory factory, TrainingPlan plan) =>
        Mongo(factory).TrainingPlans.InsertOneAsync(plan, cancellationToken: Ct);

    public static async Task<TrainingPlan?> FindAsync(FitnessApiFactory factory, Guid planId) =>
        await Mongo(factory).TrainingPlans.Find(p => p.ExternalId == planId).FirstOrDefaultAsync(Ct);

    public static async Task<string> RawAsync(FitnessApiFactory factory, Guid planId) =>
        (await FindAsync(factory, planId)).ToJson();

    public static List<FakeRealtimeNotifier.NotifyCall> Events(FitnessApiFactory factory, Guid userId) =>
        factory.Services.GetRequiredService<FakeRealtimeNotifier>().Calls
            .Where(call => call.UserId == userId)
            .ToList();
}
