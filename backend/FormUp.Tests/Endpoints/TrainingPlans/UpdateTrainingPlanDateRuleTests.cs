using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;
using FormUp.Tests.Builders;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// The date rules of <see cref="UpdateTrainingPlanEndpoint"/>, judged on the client's local today.
/// </summary>
public class UpdateTrainingPlanDateRuleTests
{
    // Monday evening in UTC, already Tuesday 2026-03-03 in Auckland.
    private static readonly DateTimeOffset Now = new(2026, 3, 2, 20, 0, 0, TimeSpan.Zero);
    private static readonly DateTime Today = new(2026, 3, 2, 0, 0, 0, DateTimeKind.Utc);

    private readonly Guid _trainerId = Guid.NewGuid();

    [Theory]
    [InlineData("UTC", 200)]
    [InlineData("Pacific/Auckland", 409)]
    public async Task HandleAsync_RemovingAMondaySession_DependsOnTheClientsTimeZone(string timeZone, int expected)
    {
        var plan = Plan(Today, WeekStatus.Published);

        var (status, _) = await SaveAsync(plan, Today, timeZone, keepSessions: false);

        status.Should().Be(expected);
    }

    [Theory]
    // stored start offset in weeks, published, session finished
    [InlineData(0, true, false)]
    [InlineData(-1, false, false)]
    [InlineData(1, false, true)]
    public async Task HandleAsync_MovingTheStartOfAStartedPlan_IsRefused(int startOffsetWeeks, bool published, bool finished)
    {
        var plan = Plan(Today.AddDays(7 * startOffsetWeeks), published ? WeekStatus.Published : WeekStatus.Draft);

        var save = () => SaveAsync(plan, Today.AddDays(21), "UTC", finished: finished);

        (await save.Should().ThrowAsync<ValidationFailureException>())
            .Which.Failures.Should().ContainSingle()
            .Which.ErrorMessage.Should().Be(ErrorCodes.StartDateLocked);
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    public async Task HandleAsync_MovingTheStartOfAPlanNotYetStarted_IsAccepted(int startOffsetWeeks, bool published)
    {
        var plan = Plan(Today.AddDays(7 * startOffsetWeeks), published ? WeekStatus.Published : WeekStatus.Draft);

        var (status, _) = await SaveAsync(plan, Today.AddDays(21), "UTC");

        status.Should().Be(200);
    }

    private TrainingPlan Plan(DateTime start, WeekStatus weekStatus)
    {
        var plan = TrainingPlanTestHelpers.CreatePlan(externalId: Guid.NewGuid(), trainerId: _trainerId);
        plan.StartDate = start;
        plan.Weeks[0].Status = weekStatus;
        plan.Weeks[0].Days = TrainingPlanTestHelpers.MaterializeDays(
            (1, new TrainingSession { SessionId = Guid.NewGuid(), Name = "Monday", Order = 1 }));

        return plan;
    }

    private async Task<(int Status, UpdateTrainingPlanEndpoint Endpoint)> SaveAsync(
        TrainingPlan plan, DateTime startDate, string timeZone, bool keepSessions = true, bool finished = false)
    {
        var session = plan.Weeks[0].Days[0].Sessions[0];
        List<SessionExecution> executions = finished
            ? [new SessionExecution { ClientId = plan.ClientId, SessionId = session.SessionId, Status = SessionExecutionStatus.Completed }]
            : [];
        var responseBody = new MemoryStream();
        var endpoint = Factory.Create<UpdateTrainingPlanEndpoint>(
            context =>
            {
                context.Request.HttpContext.User = new ClaimsPrincipal(
                    new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
                context.Response.Body = responseBody;
            },
            TrainingPlanTestHelpers.CreateMockMongoWithExecutions([plan], executions),
            TrainingPlanTestHelpers.CreateNoOpLockService(),
            new PlanConcurrencyGuard(),
            new MockDbBuilder().With(new ApplicationUser { Id = plan.ClientId, TimeZone = timeZone }).Build(),
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            new FixedTimeProvider(Now), NSubstitute.Substitute.For<FormUp.Application.Domain.Interfaces.IRealtimeNotifier>());

        await endpoint.HandleAsync(
            new UpdateTrainingPlanRequest
            {
                PlanId = plan.ExternalId,
                Name = plan.Name,
                Version = plan.Version,
                StartDate = startDate,
                Weeks =
                [
                    new UpdateTrainingWeekRequest
                    {
                        WeekNumber = 1,
                        Sessions = keepSessions
                            ? [new UpdateSessionRequest { SessionId = session.SessionId, DayOfWeek = 1, Name = session.Name, Order = 1 }]
                            : []
                    }
                ]
            },
            TestContext.Current.CancellationToken);

        return (endpoint.HttpContext.Response.StatusCode, endpoint);
    }
}
