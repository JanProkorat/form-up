using System.Net;
using System.Net.Http.Json;
using System.Text;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests that a completed or archived training plan is read-only.
/// </summary>
[Collection(TestCollection.Name)]
public class ClosedTrainingPlanWriteTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData(TrainingPlanStatus.Completed)]
    [InlineData(TrainingPlanStatus.Archived)]
    public async Task Save_ClosedPlan_Returns400AndStoresNothing(TrainingPlanStatus status)
    {
        var (coach, plan) = await SeedAsync(status, WeekStatus.Published);
        var request = new UpdateTrainingPlanRequest
        {
            PlanId = plan.ExternalId,
            Name = "Renamed",
            Version = plan.Version,
            StartDate = plan.StartDate,
            Weeks = [new UpdateTrainingWeekRequest { WeekNumber = 1 }]
        };

        await AssertRefusedAsync(plan, () =>
            coach.Http.PutAsJsonAsync($"/training/plans/{plan.ExternalId}", request, Ct));
    }

    [Theory]
    [InlineData(TrainingPlanStatus.Completed)]
    [InlineData(TrainingPlanStatus.Archived)]
    public async Task Publish_ClosedPlan_Returns400AndStoresNothing(TrainingPlanStatus status)
    {
        var (coach, plan) = await SeedAsync(status, WeekStatus.Published, WeekStatus.Draft);

        await AssertRefusedAsync(plan, () => coach.Http.PostAsync(
            $"/training/plans/{plan.ExternalId}/weeks/2/publish",
            new StringContent("{}", Encoding.UTF8, "application/json"), Ct));
    }

    private async Task<(Actor Coach, TrainingPlan Plan)> SeedAsync(
        TrainingPlanStatus status, params WeekStatus[] weeks)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(14), weeks);
        plan.Status = status;
        await TrainingPlanSeeds.InsertAsync(factory, plan);
        return (coach, plan);
    }

    private async Task AssertRefusedAsync(TrainingPlan plan, Func<Task<HttpResponseMessage>> send)
    {
        var before = await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId);

        var response = await send();

        var body = await response.Content.ReadAsStringAsync(Ct);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest, body);
        body.Should().Contain("PLAN_NOT_ACTIVE");
        (await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId)).Should().Be(before);
    }
}
