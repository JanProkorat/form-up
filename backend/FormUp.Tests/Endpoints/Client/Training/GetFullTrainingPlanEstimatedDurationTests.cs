using System.Net;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Endpoints.TrainingPlans;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.Client.Training;

/// <summary>
/// Proves <c>GET /client/training/plans/{planId}</c> fills <c>estimatedDurationMinutes</c> with the
/// same estimate the session templates use (#2579).
/// </summary>
[Collection(TestCollection.Shard4)]
public class GetFullTrainingPlanEstimatedDurationTests(FitnessApiFactory factory)
{
    [Fact]
    public async Task GetFullPlan_SessionWithKnownContent_ReturnsComputedMinutes_AndZeroForEmptySession()
    {
        var httpClient = factory.CreateClient();
        var clientEmail = $"{Guid.NewGuid():N}@integration-test.com";
        await TestHelpers.RegisterAsync(httpClient, clientEmail, "TestPass1!", "Estimate", "Duration", "Client");
        var (accessToken, _) = await TestHelpers.LoginAsync(httpClient, clientEmail, "TestPass1!");

        Guid clientUserId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var user = await db.Users.FirstAsync(u => u.Email == clientEmail, TestContext.Current.CancellationToken);
            clientUserId = user.Id;
        }

        var planId = Guid.NewGuid();
        var filledSessionId = Guid.NewGuid();
        var emptySessionId = Guid.NewGuid();

        // One set: 60 s work + default 60 s rest = 120 s = 2 whole minutes.
        var plan = new TrainingPlan
        {
            ExternalId = planId,
            ClientId = clientUserId,
            TrainerId = Guid.NewGuid(),
            Name = "Estimated Duration Plan",
            Status = TrainingPlanStatus.Active,
            Version = 1,
            DateCreated = DateTime.UtcNow.AddDays(-3),
            Weeks =
            [
                new TrainingWeek
                {
                    WeekNumber = 1,
                    Status = WeekStatus.Published,
                    DatePublished = DateTime.UtcNow.AddDays(-2),
                    Days = TrainingPlanTestHelpers.MaterializeDays(
                        (1, new TrainingSession
                        {
                            SessionId = filledSessionId,
                            Name = "Filled",
                            Order = 1,
                            StandaloneExercises =
                            [
                                new SessionExercise
                                {
                                    ExerciseId = Guid.NewGuid(),
                                    ExerciseExternalId = Guid.NewGuid(),
                                    ExerciseName = "Plank",
                                    Order = 1,
                                    Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, DurationSeconds = 60 }]
                                }
                            ]
                        }),
                        (2, new TrainingSession { SessionId = emptySessionId, Name = "Empty", Order = 1 }))
                }
            ]
        };

        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.TrainingPlans.InsertOneAsync(plan, cancellationToken: TestContext.Current.CancellationToken);
        }

        TestHelpers.SetBearerToken(httpClient, accessToken);
        var response = await httpClient.GetAsync($"/client/training/plans/{planId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        var minutesBySession = json.RootElement.GetProperty("weeks")[0].GetProperty("sessions")
            .EnumerateArray()
            .ToDictionary(
                s => s.GetProperty("sessionId").GetGuid(),
                s => s.GetProperty("estimatedDurationMinutes").GetInt32());

        minutesBySession[filledSessionId].Should().Be(2);
        minutesBySession[emptySessionId].Should().Be(0, "an empty session estimates 0, same as the template rule");
    }
}
