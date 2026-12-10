using System.Net;
using System.Net.Http.Json;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlanTemplates;

/// <summary>
/// Integration tests for the template-library list data: <c>TrainingDays</c>, <c>DaysPerWeek</c>,
/// <c>AvgSessionMinutes</c>, <c>UsedByClientCount</c>, the new search filters, and
/// <c>SourceTemplateId</c> on instantiate. Search assertions filter to each test's own data via a
/// unique name prefix.
/// </summary>
[Collection(TestCollection.Name)]
public class TrainingPlanTemplateListDataEndpointTests(FitnessApiFactory factory)
{
    private async Task<(HttpClient Client, Guid UserId)> RegisterTrainerAsync(string tag)
    {
        var client = factory.CreateClient();
        var email = $"{Guid.NewGuid():N}@template-list-data-{tag}.com";
        await TestHelpers.RegisterAsync(client, email, "TestPass1!", "Test", "Trainer", "Trainer");
        var (token, _) = await TestHelpers.LoginAsync(client, email, "TestPass1!");
        TestHelpers.SetBearerToken(client, token);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var user = await db.Users.FirstAsync(u => u.Email == email, TestContext.Current.CancellationToken);

        return (client, user.Id);
    }

    private async Task SeedTemplateAsync(TrainingPlanTemplate template)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.TrainingPlanTemplates.InsertOneAsync(
            template, cancellationToken: TestContext.Current.CancellationToken);
    }

    private async Task SeedPlanAsync(
        Guid trainerId, Guid clientId, Guid? sourceTemplateId, TrainingPlanStatus status)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.TrainingPlans.InsertOneAsync(
            new TrainingPlan
            {
                ExternalId = Guid.NewGuid(),
                ClientId = clientId,
                TrainerId = trainerId,
                Name = "Plan",
                Status = status,
                SourceTemplateId = sourceTemplateId,
                DateCreated = DateTime.UtcNow
            },
            cancellationToken: TestContext.Current.CancellationToken);
    }

    private async Task<TrainingPlanTemplate> FetchTemplateAsync(Guid externalId)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        return await mongo.TrainingPlanTemplates
            .Find(t => t.ExternalId == externalId)
            .FirstAsync(TestContext.Current.CancellationToken);
    }

    private static string Prefix() => $"ld{Guid.NewGuid():N}";

    private static TrainingSession TimedSession(int minutes) => new()
    {
        SessionId = Guid.NewGuid(),
        Name = "Timed",
        Order = 1,
        Format = WorkoutFormat.EMOM,
        FormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = minutes },
        // The workout inherits the session format, which is what the estimator times.
        Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Order = 0, Name = "Main" }]
    };

    private static async Task<List<SummaryDto>> SearchAsync(HttpClient client, string prefix, string extraQuery = "")
    {
        var response = await client.GetAsync(
            $"/training/plan-templates?search={prefix}&pageSize=100{extraQuery}",
            TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var result = await response.Content.ReadFromJsonAsync<SearchDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        return result!.Templates;
    }

    // ── TrainingDays round trip ──────────────────────────────────────────────

    [Fact]
    public async Task CreateUpdateGet_TrainingDays_RoundTripNormalizedAndDaysPerWeekFollowsThem()
    {
        var (trainer, _) = await RegisterTrainerAsync("roundtrip");

        var createResponse = await trainer.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = Prefix(),
            WeekCount = 2,
            TrainingDays = new[] { 5, 1, 3 }
        }, TestContext.Current.CancellationToken);

        createResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createResponse.Content.ReadFromJsonAsync<SummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        created!.TrainingDays.Should().Equal(1, 3, 5);
        created.DaysPerWeek.Should().Be(3);
        created.UsedByClientCount.Should().Be(0);

        var updateResponse = await trainer.PutAsJsonAsync(
            $"/training/plan-templates/{created.TemplateId}",
            new
            {
                Name = "Renamed",
                TrainingDays = new[] { 4, 2 },
                Weeks = new[] { new { WeekNumber = 1, Days = Array.Empty<object>() } },
                Version = created.Version
            }, TestContext.Current.CancellationToken);

        updateResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var detail = await trainer.GetFromJsonAsync<DetailDto>(
            $"/training/plan-templates/{created.TemplateId}", TestContext.Current.CancellationToken);
        detail!.TrainingDays.Should().Equal(2, 4);

        var stored = await FetchTemplateAsync(created.TemplateId);
        stored.DaysPerWeek.Should().Be(2);
    }

    [Fact]
    public async Task Create_WithoutTrainingDays_DaysPerWeekCountsDistinctWeekdaysWithSessions()
    {
        var (trainer, _) = await RegisterTrainerAsync("fallback");

        object Session(string name) => new
        {
            Name = name,
            Order = 1,
            Workouts = Array.Empty<object>(),
            StandaloneExercises = new[] { new { ExerciseExternalId = Guid.NewGuid(), ExerciseName = "Plank", Order = 1 } }
        };

        var response = await trainer.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = Prefix(),
            Weeks = new[]
            {
                new
                {
                    WeekNumber = 1,
                    Days = new[]
                    {
                        new { DayOfWeek = 1, Sessions = new[] { Session("A") } },
                        new { DayOfWeek = 4, Sessions = new[] { Session("B") } },
                        new { DayOfWeek = 6, Sessions = Array.Empty<object>() }
                    }
                }
            }
        }, TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<SummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.TrainingDays.Should().BeEmpty();
        body.DaysPerWeek.Should().Be(2, "only days holding a session count");
    }

    [Fact]
    public async Task Copy_CarriesTrainingDays()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("copy");
        var source = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName(Prefix()).WithTrainingDays(2, 6).Build();
        await SeedTemplateAsync(source);

        var response = await trainer.PostAsync(
            $"/training/plan-templates/{source.ExternalId}/copy", null, TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<SummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.TrainingDays.Should().Equal(2, 6);
        body.DaysPerWeek.Should().Be(2);
    }

    [Fact]
    public async Task FromPlan_DerivesTrainingDaysFromDaysWithSessions()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("fromplan");
        var clientId = await TestHelpers.RegisterLinkedClientAsync(
            factory, trainerId, TestContext.Current.CancellationToken);

        TrainingDay Day(int dayOfWeek, bool withSession) => new()
        {
            DayOfWeek = dayOfWeek,
            Sessions = withSession ? [TimedSession(10)] : []
        };

        var plan = new TrainingPlan
        {
            ExternalId = Guid.NewGuid(),
            ClientId = clientId,
            TrainerId = trainerId,
            Name = "Source",
            Status = TrainingPlanStatus.Active,
            DateCreated = DateTime.UtcNow,
            Weeks =
            [
                new TrainingWeek { WeekNumber = 1, Days = [Day(1, false), Day(2, true), Day(4, true), Day(7, false)] }
            ]
        };
        using (var scope = factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<IMongoContext>().TrainingPlans
                .InsertOneAsync(plan, cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await trainer.PostAsJsonAsync("/training/plan-templates/from-plan", new
        {
            PlanId = plan.ExternalId,
            Name = Prefix()
        }, TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<SummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.TrainingDays.Should().Equal(2, 4);
        body.DaysPerWeek.Should().Be(2);
    }

    // ── instantiate ──────────────────────────────────────────────────────────

    [Fact]
    public async Task Instantiate_StoresSourceTemplateIdOnThePlan()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("instantiate");
        var clientUserId = await TestHelpers.RegisterLinkedClientAsync(
            factory, trainerId, TestContext.Current.CancellationToken);

        Guid clientPublicId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            clientPublicId = (await db.ClientProfiles.FirstAsync(
                cp => cp.UserId == clientUserId, TestContext.Current.CancellationToken)).PublicId;
        }

        var template = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName(Prefix()).Build();
        await SeedTemplateAsync(template);

        var response = await trainer.PostAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}/instantiate",
            new { ClientId = clientPublicId, Name = "From template" }, TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<InstantiatedDto>(
            cancellationToken: TestContext.Current.CancellationToken);

        using var verifyScope = factory.Services.CreateScope();
        var plan = await verifyScope.ServiceProvider.GetRequiredService<IMongoContext>().TrainingPlans
            .Find(p => p.ExternalId == created!.PlanId)
            .FirstAsync(TestContext.Current.CancellationToken);
        plan.SourceTemplateId.Should().Be(template.ExternalId);
    }

    // ── summary data ─────────────────────────────────────────────────────────

    [Fact]
    public async Task Search_AvgSessionMinutes_IsRoundedMeanOrNullWithoutSessions()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("avg");
        var prefix = Prefix();

        // 10 min and 15 min sessions -> 12.5 -> 13
        var withSessions = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName($"{prefix}-with")
            .WithSession(TimedSession(10)).WithSession(TimedSession(15)).Build();
        var empty = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName($"{prefix}-empty").Build();
        await SeedTemplateAsync(withSessions);
        await SeedTemplateAsync(empty);

        var templates = await SearchAsync(trainer, prefix);

        templates.Single(t => t.TemplateId == withSessions.ExternalId).AvgSessionMinutes.Should().Be(13);
        templates.Single(t => t.TemplateId == withSessions.ExternalId).DaysPerWeek.Should().Be(1);
        templates.Single(t => t.TemplateId == empty.ExternalId).AvgSessionMinutes.Should().BeNull();
        templates.Single(t => t.TemplateId == empty.ExternalId).DaysPerWeek.Should().Be(0);
    }

    [Fact]
    public async Task Search_UsedByClientCount_CountsDistinctClientsOfCallerOnDraftAndActivePlans()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("usage");
        var otherTrainerId = Guid.NewGuid();
        var template = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName(Prefix()).WithVisibility(LibraryVisibility.Public).Build();
        await SeedTemplateAsync(template);

        var clientA = Guid.NewGuid();
        var clientB = Guid.NewGuid();
        await SeedPlanAsync(trainerId, clientA, template.ExternalId, TrainingPlanStatus.Active);
        await SeedPlanAsync(trainerId, clientA, template.ExternalId, TrainingPlanStatus.Draft);
        await SeedPlanAsync(trainerId, clientB, template.ExternalId, TrainingPlanStatus.Draft);
        await SeedPlanAsync(trainerId, Guid.NewGuid(), template.ExternalId, TrainingPlanStatus.Completed);
        await SeedPlanAsync(trainerId, Guid.NewGuid(), template.ExternalId, TrainingPlanStatus.Archived);
        await SeedPlanAsync(otherTrainerId, Guid.NewGuid(), template.ExternalId, TrainingPlanStatus.Active);

        var templates = await SearchAsync(trainer, template.Name);

        templates.Single(t => t.TemplateId == template.ExternalId).UsedByClientCount.Should().Be(2);
    }

    // ── search filters ───────────────────────────────────────────────────────

    [Fact]
    public async Task Search_DaysPerWeekFilter_MatchesAnyOfTheValues()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("filter-days");
        var prefix = Prefix();
        var twoDays = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName($"{prefix}-2").WithTrainingDays(1, 4).Build();
        var threeDays = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName($"{prefix}-3").WithTrainingDays(1, 3, 5).Build();
        var fourDays = new TrainingPlanTemplateBuilder()
            .WithOwnerId(trainerId).WithName($"{prefix}-4").WithTrainingDays(1, 2, 3, 5).Build();
        await SeedTemplateAsync(twoDays);
        await SeedTemplateAsync(threeDays);
        await SeedTemplateAsync(fourDays);

        (await SearchAsync(trainer, prefix, "&daysPerWeek=3")).Select(t => t.TemplateId)
            .Should().Equal(threeDays.ExternalId);
        (await SearchAsync(trainer, prefix, "&daysPerWeek=2&daysPerWeek=4")).Select(t => t.TemplateId)
            .Should().BeEquivalentTo([twoDays.ExternalId, fourDays.ExternalId]);
        (await SearchAsync(trainer, prefix)).Should().HaveCount(3);
    }

    [Fact]
    public async Task Search_LengthBuckets_MatchBoundsAndNonContiguousBucketsSkipTheGap()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("filter-weeks");
        var prefix = Prefix();
        var ids = new Dictionary<int, Guid>();
        foreach (var weeks in new[] { 4, 5, 8, 9, 12, 13 })
        {
            var template = new TrainingPlanTemplateBuilder()
                .WithOwnerId(trainerId).WithName($"{prefix}-{weeks}").WithWeekCount(weeks).Build();
            await SeedTemplateAsync(template);
            ids[weeks] = template.ExternalId;
        }

        async Task<List<Guid>> LengthsAsync(string query) =>
            (await SearchAsync(trainer, prefix, query)).Select(t => t.TemplateId).ToList();

        (await LengthsAsync("&length=UpTo4")).Should().BeEquivalentTo([ids[4]]);
        (await LengthsAsync("&length=From5To8")).Should().BeEquivalentTo([ids[5], ids[8]]);
        (await LengthsAsync("&length=From9To12")).Should().BeEquivalentTo([ids[9], ids[12]]);
        (await LengthsAsync("&length=Over12")).Should().BeEquivalentTo([ids[13]]);

        // Two buckets with a gap: the 8-week template in between stays out.
        (await LengthsAsync("&length=UpTo4&length=Over12")).Should().BeEquivalentTo([ids[4], ids[13]]);
    }

    [Fact]
    public async Task Search_UsageFilter_SplitsUsedFromUnusedAndBothValuesKeepEverything()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("filter-inuse");
        var prefix = Prefix();
        var used = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-used").Build();
        var unused = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-unused").Build();
        var endedOnly = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-ended").Build();
        await SeedTemplateAsync(used);
        await SeedTemplateAsync(unused);
        await SeedTemplateAsync(endedOnly);
        await SeedPlanAsync(trainerId, Guid.NewGuid(), used.ExternalId, TrainingPlanStatus.Active);
        await SeedPlanAsync(trainerId, Guid.NewGuid(), endedOnly.ExternalId, TrainingPlanStatus.Completed);

        var inUse = await SearchAsync(trainer, prefix, "&usage=InUse");
        var notInUse = await SearchAsync(trainer, prefix, "&usage=NotInUse");
        var both = await SearchAsync(trainer, prefix, "&usage=InUse&usage=NotInUse");

        inUse.Select(t => t.TemplateId).Should().Equal(used.ExternalId);
        notInUse.Select(t => t.TemplateId).Should().BeEquivalentTo([unused.ExternalId, endedOnly.ExternalId]);
        both.Select(t => t.TemplateId).Should().BeEquivalentTo([used.ExternalId, unused.ExternalId, endedOnly.ExternalId]);
    }

    [Fact]
    public async Task Search_GoalAndDifficultyLists_OrWithinAFilterAndAcrossFilters()
    {
        var (trainer, trainerId) = await RegisterTrainerAsync("filter-goal");
        var prefix = Prefix();
        var loseFatBeginner = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-a")
            .WithGoal(TrainingTemplateGoal.LoseFat).WithDifficulty(ExerciseDifficulty.Beginner).Build();
        var gainMuscleAdvanced = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-b")
            .WithGoal(TrainingTemplateGoal.GainMuscle).WithDifficulty(ExerciseDifficulty.Advanced).Build();
        var strengthBeginner = new TrainingPlanTemplateBuilder().WithOwnerId(trainerId).WithName($"{prefix}-c")
            .WithGoal(TrainingTemplateGoal.Strength).WithDifficulty(ExerciseDifficulty.Beginner).Build();
        await SeedTemplateAsync(loseFatBeginner);
        await SeedTemplateAsync(gainMuscleAdvanced);
        await SeedTemplateAsync(strengthBeginner);

        (await SearchAsync(trainer, prefix, "&goal=LoseFat&goal=GainMuscle")).Select(t => t.TemplateId)
            .Should().BeEquivalentTo([loseFatBeginner.ExternalId, gainMuscleAdvanced.ExternalId]);
        (await SearchAsync(trainer, prefix, "&difficulty=Beginner")).Select(t => t.TemplateId)
            .Should().BeEquivalentTo([loseFatBeginner.ExternalId, strengthBeginner.ExternalId]);
        (await SearchAsync(trainer, prefix, "&goal=LoseFat&goal=GainMuscle&difficulty=Beginner")).Select(t => t.TemplateId)
            .Should().Equal(loseFatBeginner.ExternalId);
    }

    [Theory]
    [InlineData("length=Huge")]
    [InlineData("goal=Nope")]
    [InlineData("daysPerWeek=0")]
    [InlineData("daysPerWeek=8")]
    [InlineData("length=UpTo4&length=From5To8&length=From9To12&length=Over12&length=UpTo4")]
    [InlineData("usage=Nope")]
    [InlineData("usage=InUse&usage=NotInUse&usage=InUse")]
    public async Task Search_InvalidFilter_Returns400(string query)
    {
        var (trainer, _) = await RegisterTrainerAsync("filter-invalid");

        var response = await trainer.GetAsync(
            $"/training/plan-templates?{query}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    private sealed class SummaryDto
    {
        public Guid TemplateId { get; set; }
        public int Version { get; set; }
        public List<int> TrainingDays { get; set; } = [];
        public int DaysPerWeek { get; set; }
        public int? AvgSessionMinutes { get; set; }
        public int UsedByClientCount { get; set; }
    }

    private sealed class DetailDto
    {
        public List<int> TrainingDays { get; set; } = [];
    }

    private sealed class SearchDto
    {
        public List<SummaryDto> Templates { get; set; } = [];
    }

    private sealed class InstantiatedDto
    {
        public Guid PlanId { get; set; }
    }
}
