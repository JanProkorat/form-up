using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Real-database tests for the realtime event of a plan save and the overlap rule for added weeks.
/// </summary>
[Collection(TestCollection.Name)]
public class UpdateTrainingPlanEventAndOverlapTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateTime Start => TrainingPlanSeeds.CurrentMonday().AddDays(14);

    [Theory]
    [InlineData(WeekStatus.Published, 1)]
    [InlineData(WeekStatus.Draft, 0)]
    public async Task Save_SendsAnEventOnlyWhenAWeekIsPublished(WeekStatus status, int expectedEvents)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, Start, status);

        var response = await SaveAsync(coach, plan, addedWeeks: 0);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        var events = TrainingPlanSeeds.Events(factory, client.UserId);
        events.Should().HaveCount(expectedEvents);
        events.Should().OnlyContain(e => e.EventType == "trainingplanupdated"
            && JsonSerializer.Serialize(e.Payload, (JsonSerializerOptions?)null) == $$"""{"PlanId":"{{plan.ExternalId}}"}""");
    }

    [Fact]
    public async Task Save_AddedWeeksIntoTheNextPlan_Returns409AndStoresNothing()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, Start, WeekStatus.Published);
        await SeedAsync(coach, client, Start.AddDays(14), WeekStatus.Draft);
        var before = await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId);

        var response = await SaveAsync(coach, plan, addedWeeks: 2);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("PLAN_OVERLAP");
        (await TrainingPlanSeeds.RawAsync(factory, plan.ExternalId)).Should().Be(before);
        TrainingPlanSeeds.Events(factory, client.UserId).Should().BeEmpty();
    }

    [Fact]
    public async Task Save_AddedWeeksUpToTheDayBeforeTheNextPlan_IsSaved()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, Start, WeekStatus.Draft);
        await SeedAsync(coach, client, Start.AddDays(14), WeekStatus.Draft);

        var response = await SaveAsync(coach, plan, addedWeeks: 1);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId))!.Weeks.Should().HaveCount(2);
    }

    [Theory]
    // other plan start offset in days, its week count, weeks added to the edited plan
    [InlineData(0, 1, 0)]
    [InlineData(-7, 2, 1)]
    public async Task Save_OnAnAlreadyOverlappingPlanWithoutNewOverlap_IsSaved(int offsetDays, int weeks, int addedWeeks)
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = await SeedAsync(coach, client, Start, WeekStatus.Draft);
        await SeedAsync(
            coach, client, Start.AddDays(offsetDays), Enumerable.Repeat(WeekStatus.Draft, weeks).ToArray());

        var response = await SaveAsync(coach, plan, addedWeeks);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
    }

    private async Task<TrainingPlan> SeedAsync(Actor coach, Actor client, DateTime start, params WeekStatus[] weeks)
    {
        var plan = TrainingPlanSeeds.Plan(coach, client, start, weeks);
        await TrainingPlanSeeds.InsertAsync(factory, plan);
        return plan;
    }

    /// <summary>Saves the plan with its stored weeks emptied, a new name, and some weeks appended.</summary>
    private static Task<HttpResponseMessage> SaveAsync(Actor coach, TrainingPlan plan, int addedWeeks) =>
        coach.Http.PutAsJsonAsync(
            $"/training/plans/{plan.ExternalId}",
            new UpdateTrainingPlanRequest
            {
                PlanId = plan.ExternalId,
                Name = "Renamed",
                Version = plan.Version,
                StartDate = plan.StartDate,
                Weeks = Enumerable.Range(1, plan.Weeks.Count + addedWeeks)
                    .Select(number => new UpdateTrainingWeekRequest { WeekNumber = number })
                    .ToList()
            },
            Json,
            Ct);
}
