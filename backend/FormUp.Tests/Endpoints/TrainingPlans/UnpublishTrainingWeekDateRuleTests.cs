using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlans.UnpublishTrainingWeek;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// The "week has started" rule of <see cref="UnpublishTrainingWeekEndpoint"/>, judged on the client's
/// local today, and the answer to a write that matched nothing.
/// </summary>
public class UnpublishTrainingWeekDateRuleTests
{
    private static readonly DateTime WeekStart = new(2026, 3, 2, 0, 0, 0, DateTimeKind.Utc);

    private readonly Guid _trainerId = Guid.NewGuid();

    [Theory]
    // Sunday evening in UTC is already Monday in Auckland.
    [InlineData("2026-03-01T20:00:00Z", "UTC", 200)]
    [InlineData("2026-03-01T20:00:00Z", "Pacific/Auckland", 409)]
    // Early Monday in UTC is still Sunday in Los Angeles.
    [InlineData("2026-03-02T03:00:00Z", "UTC", 409)]
    [InlineData("2026-03-02T03:00:00Z", "America/Los_Angeles", 200)]
    public async Task HandleAsync_WeekStartingMonday_DependsOnTheClientsLocalDate(string now, string timeZone, int expected)
    {
        var plan = Plan();
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);

        var status = await UnpublishAsync(plan, mongo, DateTimeOffset.Parse(now), timeZone);

        status.Should().Be(expected);
    }

    [Fact]
    public async Task HandleAsync_WriteMatchesNothing_Returns409()
    {
        var plan = Plan();
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);
        mongo.TrainingPlans.FindOneAndUpdateAsync(
                Arg.Any<FilterDefinition<TrainingPlan>>(),
                Arg.Any<UpdateDefinition<TrainingPlan>>(),
                Arg.Any<FindOneAndUpdateOptions<TrainingPlan, TrainingPlan>>(),
                Arg.Any<CancellationToken>())
            .Returns((TrainingPlan?)null);

        var status = await UnpublishAsync(plan, mongo, new DateTimeOffset(WeekStart.AddDays(-7)), "UTC");

        status.Should().Be(409);
    }

    private TrainingPlan Plan()
    {
        var plan = TrainingPlanTestHelpers.CreatePlan(trainerId: _trainerId, status: TrainingPlanStatus.Active);
        plan.StartDate = WeekStart;
        plan.Weeks[0].Status = WeekStatus.Published;

        return plan;
    }

    private async Task<int> UnpublishAsync(TrainingPlan plan, IMongoContext mongo, DateTimeOffset now, string timeZone)
    {
        var endpoint = Factory.Create<UnpublishTrainingWeekEndpoint>(
            context =>
            {
                context.Request.HttpContext.User = new ClaimsPrincipal(
                    new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
                context.Response.Body = new MemoryStream();
            },
            mongo,
            new MockDbBuilder().With(new ApplicationUser { Id = plan.ClientId, TimeZone = timeZone }).Build(),
            TrainingPlanTestHelpers.CreateNoOpLockService(),
            Substitute.For<IRealtimeNotifier>(),
            new PlanConcurrencyGuard(),
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            new FixedTimeProvider(now));

        await endpoint.HandleAsync(
            new UnpublishTrainingWeekRequest { PlanId = plan.ExternalId, WeekNumber = 1 },
            TestContext.Current.CancellationToken);

        return endpoint.HttpContext.Response.StatusCode;
    }
}
