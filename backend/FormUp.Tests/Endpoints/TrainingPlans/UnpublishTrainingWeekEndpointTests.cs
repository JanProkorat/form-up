using System.Net;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests for unpublishing a training plan week.
/// </summary>
[Collection(TestCollection.Name)]
public class UnpublishTrainingWeekEndpointTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateTime FutureStart => TrainingPlanSeeds.CurrentMonday().AddDays(14);

    [Fact]
    public async Task Unpublish_OneOfTwoPublished_DraftsTheWeekKeepsPlanActiveAndSendsOneEvent()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, FutureStart, WeekStatus.Published, WeekStatus.Published);

        var response = await UnpublishAsync(coach, plan.ExternalId, 2);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        var stored = (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId))!;
        stored.Status.Should().Be(TrainingPlanStatus.Active);
        stored.Version.Should().Be(2);
        stored.Weeks[1].Status.Should().Be(WeekStatus.Draft);
        stored.Weeks[1].DatePublished.Should().BeNull();
        stored.Weeks[0].Status.Should().Be(WeekStatus.Published);

        var sent = TrainingPlanSeeds.Events(factory, client.UserId).Should().ContainSingle().Subject;
        sent.EventType.Should().Be("trainingplanupdated");
        JsonSerializer.Serialize(sent.Payload).Should().Be($$"""{"PlanId":"{{plan.ExternalId}}","WeekNumber":2}""");

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        (await db.Notifications.AsNoTracking().AnyAsync(n => n.RecipientUserId == client.UserId, Ct))
            .Should().BeFalse();
    }

    [Fact]
    public async Task Unpublish_LastPublishedWeek_ReturnsThePlanToDraft()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, FutureStart, WeekStatus.Published, WeekStatus.Draft);

        var response = await UnpublishAsync(coach, plan.ExternalId, 1);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId))!.Status.Should().Be(TrainingPlanStatus.Draft);
    }

    [Fact]
    public async Task Unpublish_WeekWhoseMondayArrived_Returns409AndStoresNothing()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, TrainingPlanSeeds.CurrentMonday(), WeekStatus.Published);

        await AssertRefusedAsync(coach, client, plan, 1, HttpStatusCode.Conflict, "WEEK_ALREADY_STARTED");
    }

    [Fact]
    public async Task Unpublish_WeekWithAStartedSession_Returns409AndStoresNothing()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, FutureStart, WeekStatus.Published, WeekStatus.Published);
        await TrainingPlanSeeds.Mongo(factory).SessionExecutions.InsertOneAsync(
            TrainingPlanSeeds.Execution(plan, plan.FirstSession(2)), cancellationToken: Ct);

        await AssertRefusedAsync(coach, client, plan, 2, HttpStatusCode.Conflict, "WEEK_HAS_STARTED_SESSIONS");
    }

    [Theory]
    [InlineData(2)]
    [InlineData(9)]
    public async Task Unpublish_DraftOrMissingWeek_Returns400(int weekNumber)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, FutureStart, WeekStatus.Published, WeekStatus.Draft);

        await AssertRefusedAsync(coach, client, plan, weekNumber, HttpStatusCode.BadRequest, "Week");
    }

    [Fact]
    public async Task Unpublish_PlanThatIsNotActive_Returns400()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(coach, client, FutureStart, WeekStatus.Published);
        plan.Status = TrainingPlanStatus.Archived;
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        await AssertRefusedAsync(coach, client, plan, 1, HttpStatusCode.BadRequest, "PLAN_NOT_ACTIVE");
    }

    [Fact]
    public async Task Unpublish_AnotherCoachOrLostCapability_Returns404()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory, link => link.CanViewTrainingPlans(false));
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = await SeedAsync(coach, client, FutureStart, WeekStatus.Published);

        (await UnpublishAsync(other, plan.ExternalId, 1)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await UnpublishAsync(coach, plan.ExternalId, 1)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId))!.Version.Should().Be(1);
    }

    private async Task<TrainingPlan> SeedAsync(Actor coach, Actor client, DateTime start, params WeekStatus[] weeks)
    {
        var plan = TrainingPlanSeeds.Plan(coach, client, start, weeks);
        await TrainingPlanSeeds.InsertAsync(factory, plan);
        return plan;
    }

    private static Task<HttpResponseMessage> UnpublishAsync(Actor coach, Guid planId, int weekNumber) =>
        coach.Http.PostAsync(
            $"/training/plans/{planId}/weeks/{weekNumber}/unpublish",
            new StringContent("{}", System.Text.Encoding.UTF8, "application/json"), Ct);

    private async Task AssertRefusedAsync(
        Actor coach, Actor client, TrainingPlan plan, int weekNumber, HttpStatusCode status, string inBody)
    {
        var before = await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId);

        var response = await UnpublishAsync(coach, plan.ExternalId, weekNumber);

        var body = await response.Content.ReadAsStringAsync(Ct);
        response.StatusCode.Should().Be(status, body);
        body.Should().Contain(inBody);
        (await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId)).Should().Be(before);
        TrainingPlanSeeds.Events(factory, client.UserId).Should().BeEmpty();
    }
}
