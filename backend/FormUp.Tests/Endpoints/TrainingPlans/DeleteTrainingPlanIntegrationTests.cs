using System.Net;
using FluentAssertions;
using FormUp.Application.Domain.Enums;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests for the permanent delete of a training plan.
/// </summary>
[Collection(TestCollection.Name)]
public class DeleteTrainingPlanIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Theory]
    // start offset in weeks, week status
    [InlineData(2, WeekStatus.Published)]
    [InlineData(-2, WeekStatus.Draft)]
    public async Task Delete_PlanThatNeverStarted_RemovesItForGood(int startOffsetWeeks, WeekStatus status)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(
            coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(7 * startOffsetWeeks), status, status);
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        var response = await coach.Http.DeleteAsync($"/training/plans/{plan.ExternalId}", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent, await response.Content.ReadAsStringAsync(Ct));
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId)).Should().BeNull();
        TrainingPlanSeeds.Events(factory, client.UserId).Should().BeEmpty();
    }

    [Theory]
    // a published week that started; or a session with results in a week still to come
    [InlineData(0, false)]
    [InlineData(2, true)]
    public async Task Delete_StartedPlan_Returns409AndKeepsIt(int startOffsetWeeks, bool hasResults)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(
            coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(7 * startOffsetWeeks), WeekStatus.Published);
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        if (hasResults)
        {
            await TrainingPlanSeeds.Mongo(factory).SessionExecutions.InsertOneAsync(
                TrainingPlanSeeds.Execution(plan, plan.FirstSession(1)), cancellationToken: Ct);
        }

        var response = await coach.Http.DeleteAsync($"/training/plans/{plan.ExternalId}", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("PLAN_ALREADY_STARTED");
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId)).Should().NotBeNull();
    }

    [Fact]
    public async Task Delete_AnotherCoachOrLostCapability_Returns404AndKeepsIt()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory, link => link.CanViewTrainingPlans(false));
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = TrainingPlanSeeds.Plan(
            coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(14), WeekStatus.Draft);
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        var foreign = await other.Http.DeleteAsync($"/training/plans/{plan.ExternalId}", Ct);
        var lost = await coach.Http.DeleteAsync($"/training/plans/{plan.ExternalId}", Ct);

        foreign.StatusCode.Should().Be(HttpStatusCode.NotFound);
        lost.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId)).Should().NotBeNull();
    }
}
