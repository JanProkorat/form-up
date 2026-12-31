using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Endpoints.ClientTraining;
using FormUp.Tests.Endpoints.NutritionPlans;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;

namespace FormUp.Tests.Endpoints.Trainers;

/// <summary>
/// Integration tests for GET /trainer/clients/{clientId}/plans — issues #528, #650, #840.
///
/// #840 standardised the canonical Mongo clientId on ApplicationUser.Id: NutritionPlan.ClientId
/// and TrainingPlan.ClientId are now keyed on UserId (previously ClientProfile.PublicId, see
/// #528/#650). ListClientPlansEndpoint filters plans by clientProfile.UserId and scores each
/// nutrition plan from its own meal logs.
///
/// These tests use real PostgreSQL + MongoDB (Testcontainers) to validate that plans are only
/// found when ClientId == UserId — not when it equals the now-stale PublicId. A mock-based
/// test cannot catch this class of bug because mocks ignore the filter value.
/// </summary>
[Collection(TestCollection.Shard3)]
public class ListClientPlansIntegrationTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private static string UniqueEmail(string tag) => $"{Guid.NewGuid():N}@listplans-{tag}.com";

    // ── helpers ───────────────────────────────────────────────────────────────

    private async Task<(HttpClient Http, long ProfessionalProfileId, Guid UserId)> SetupTrainerAsync()
    {
        var http = factory.CreateClient();
        var email = UniqueEmail("trainer");

        await TestHelpers.RegisterAsync(http, email, "TestPass1!", "Test", "Trainer", "Trainer");
        await factory.GrantRoleAsync(email, "Nutritionist");
        var (token, _) = await TestHelpers.LoginAsync(http, email, "TestPass1!");
        TestHelpers.SetBearerToken(http, token);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var user = await db.Users.FirstAsync(
            u => u.Email == email, TestContext.Current.CancellationToken);
        var profile = await db.ProfessionalProfiles.FirstAsync(
            p => p.UserId == user.Id, TestContext.Current.CancellationToken);

        return (http, profile.Id, user.Id);
    }

    private async Task<(Guid ClientPublicId, long ClientProfileId, Guid ClientUserId)>
        SetupClientAsync()
    {
        var http = factory.CreateClient();
        var email = UniqueEmail("client");

        await TestHelpers.RegisterAsync(http, email, "TestPass1!", "Test", "Client", "Client");
        await TestHelpers.LoginAsync(http, email, "TestPass1!");

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var user = await db.Users.FirstAsync(
            u => u.Email == email, TestContext.Current.CancellationToken);
        var profile = await db.ClientProfiles.FirstAsync(
            cp => cp.UserId == user.Id, TestContext.Current.CancellationToken);

        return (profile.PublicId, profile.Id, user.Id);
    }

    private async Task LinkTrainerToClientAsync(long trainerProfileId, long clientProfileId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        db.ClientProfessionalLinks.Add(new ClientProfessionalLink
        {
            PublicId = Guid.NewGuid(),
            ProfessionalProfileId = trainerProfileId,
            ClientProfileId = clientProfileId,
            ProfessionalRole = UserRole.Trainer,
            ConnectionState = ConnectionState.Connected,
            CanViewTrainingPlans = true,
            CanViewNutritionPlans = true,
            DateCreated = DateTime.UtcNow,
        });

        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    // ── regression guard tests ────────────────────────────────────────────────

    /// <summary>
    /// Regression guard for #840: NutritionPlan.ClientId is now keyed on
    /// ApplicationUser.Id (the canonical clientId — previously it was
    /// ClientProfile.PublicId, see #528). A plan seeded with UserId must be
    /// returned by the endpoint.
    /// </summary>
    [Fact]
    public async Task Plans_SeededWithUserId_AreReturnedByTrainer()
    {
        var (trainerHttp, trainerProfileId, trainerUserId) = await SetupTrainerAsync();
        var (clientPublicId, clientProfileId, clientUserId) = await SetupClientAsync();
        await LinkTrainerToClientAsync(trainerProfileId, clientProfileId);

        // Seed a NutritionPlan with ClientId = UserId (the canonical key post-#840)
        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.NutritionPlans.InsertOneAsync(new NutritionPlan
            {
                Id = ObjectId.GenerateNewId(),
                ExternalId = Guid.NewGuid(),
                ClientId = clientUserId,   // ← MUST be UserId, not PublicId (#840)
                NutritionistId = trainerUserId,
                Name = "Test Plan UserId",
                Status = NutritionPlanStatus.Active,
                StartDate = DateTime.UtcNow.AddDays(-7),
                Weeks = [],
                Version = 1,
                DateCreated = DateTime.UtcNow,
            }, cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await trainerHttp.GetAsync(
            $"/trainer/clients/{clientPublicId}/plans",
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var body = await response.Content.ReadFromJsonAsync<PlansResponse>(
            JsonOptions, cancellationToken: TestContext.Current.CancellationToken);

        body!.Plans.Should().HaveCountGreaterThanOrEqualTo(1,
            "the plan seeded with ClientId = UserId must appear in the list");
        body.Plans.Should().Contain(p => p.Name == "Test Plan UserId");
    }

    /// <summary>
    /// Regression guard for #840: a plan seeded with ClientId = ClientProfile.PublicId
    /// (the now-stale key, prior to #840) must NOT appear in the response — proving the
    /// filter was re-keyed to UserId, not left matching either identifier.
    /// </summary>
    [Fact]
    public async Task Plans_SeededWithPublicIdInsteadOfUserId_AreNotReturned()
    {
        var (trainerHttp, trainerProfileId, trainerUserId) = await SetupTrainerAsync();
        var (clientPublicId, clientProfileId, _) = await SetupClientAsync();
        await LinkTrainerToClientAsync(trainerProfileId, clientProfileId);

        // Seed a NutritionPlan with ClientId = PublicId (wrong key post-#840 — the old key)
        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.NutritionPlans.InsertOneAsync(new NutritionPlan
            {
                Id = ObjectId.GenerateNewId(),
                ExternalId = Guid.NewGuid(),
                ClientId = clientPublicId,   // ← WRONG: PublicId not UserId (#840)
                NutritionistId = Guid.NewGuid(),
                Name = "WrongKey Plan PublicId",
                Status = NutritionPlanStatus.Active,
                StartDate = DateTime.UtcNow.AddDays(-7),
                Weeks = [],
                Version = 1,
                DateCreated = DateTime.UtcNow,
            }, cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await trainerHttp.GetAsync(
            $"/trainer/clients/{clientPublicId}/plans",
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var body = await response.Content.ReadFromJsonAsync<PlansResponse>(
            JsonOptions, cancellationToken: TestContext.Current.CancellationToken);

        body!.Plans.Should().NotContain(p => p.Name == "WrongKey Plan PublicId",
            "a plan whose ClientId is PublicId (not UserId) must not match the filter post-#840");
    }

    /// <summary>
    /// Regression guard for #840 (supersedes #650): NutritionPlan.ClientId and MealLog.ClientId
    /// are both keyed on UserId, so scoring an active plan finds the logged meal. This test seeds a real, published nutrition plan and a matching meal
    /// log — both keyed on UserId — through the real (unmocked) ComplianceService, and
    /// asserts the endpoint's HTTP response reports non-zero compliance.
    /// </summary>
    [Fact]
    public async Task Plans_AdheredNutritionPlanWithMealLogsOnUserId_ReportsNonZeroNutritionCompliance()
    {
        var (trainerHttp, trainerProfileId, trainerUserId) = await SetupTrainerAsync();
        var (clientPublicId, clientProfileId, clientUserId) = await SetupClientAsync();
        await LinkTrainerToClientAsync(trainerProfileId, clientProfileId);

        var today = DateTime.UtcNow.Date;
        var dow = (int)today.DayOfWeek;
        dow = dow == 0 ? 7 : dow;
        var mondayThisWeek = today.AddDays(-(dow - 1));

        var plan = PlanTestHelpers.CreatePlan(
            clientId: clientUserId,
            status: NutritionPlanStatus.Active,
            weekCount: 1,
            nutritionistId: trainerUserId,
            name: "Adhered Nutrition Plan");
        plan.Id = ObjectId.GenerateNewId();
        plan.StartDate = mondayThisWeek;
        plan.Weeks[0].Status = WeekStatus.Published;
        plan.Weeks[0].DatePublished = mondayThisWeek;
        plan.Weeks[0].Days[dow - 1].Meals = [PlanTestHelpers.CreateMeal(kind: MealKind.Breakfast)];

        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.NutritionPlans.InsertOneAsync(
                plan, cancellationToken: TestContext.Current.CancellationToken);

            // MealLog.ClientId is keyed on ApplicationUser.Id (#840) — matches the plan.
            await mongo.MealLogs.InsertOneAsync(new MealLog
            {
                Id = ObjectId.GenerateNewId(),
                ClientId = clientUserId,
                PlanId = plan.ExternalId,
                MealId = plan.Weeks[0].Days[dow - 1].Meals[0].MealId,
                EatenAt = DateTime.UtcNow,
                FoodsEaten = [],
            }, cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await trainerHttp.GetAsync(
            $"/trainer/clients/{clientPublicId}/plans",
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var body = await response.Content.ReadFromJsonAsync<PlansResponse>(
            JsonOptions, cancellationToken: TestContext.Current.CancellationToken);

        var planItem = body!.Plans.Single(p => p.Name == "Adhered Nutrition Plan");
        planItem.ResultSummary.CompliancePercent.Should().NotBeNull()
            .And.NotBe(0m, "the client logged the planned meal — compliance must not be 0%");
    }

    /// <summary>
    /// Regression guard for #650: proves the same PublicId key fix also yields non-zero
    /// TRAINING compliance from the real (unmocked) ComplianceService — the design review
    /// for #650 explicitly called out that <c>CalculateComplianceAsync</c> computes both
    /// nutrition and training percentages from the caller-supplied id, so passing UserId
    /// forced BOTH to 0%, not just nutrition. ListClientPlansEndpoint only surfaces
    /// nutrition compliance in its response DTO (training-plan items never carry a
    /// CompliancePercent), so this test calls the real IComplianceService directly with
    /// clientPublicId to verify the underlying computation.
    /// </summary>
    [Fact]
    public async Task ComplianceService_CalledWithPublicIdAndCompletedSession_ReportsNonZeroTrainingCompliance()
    {
        var (clientPublicId, _, _) = await SetupClientAsync();

        using var scope = factory.Services.CreateScope();

        var sessionId = Guid.NewGuid();
        var exerciseIds = new List<Guid> { Guid.NewGuid(), Guid.NewGuid() };

        var plan = TrainingCompletionTestHelpers.CreateActivePlan(
            clientId: clientPublicId,
            sessionId: sessionId,
            exerciseIds: exerciseIds);
        plan.Id = ObjectId.GenerateNewId();

        // The plan's Monday session (DayOfWeek == 1) always uses `sessionId` regardless of
        // "today" — evaluate compliance for that single day to avoid weekday flakiness.
        var mondaySession = plan.StartDate!.Value;

        var completion = TrainingCompletionTestHelpers.CreateCompletion(
            clientId: clientPublicId,
            sessionId: sessionId,
            date: mondaySession,
            completedExerciseIds: exerciseIds);
        completion.Id = ObjectId.GenerateNewId();

        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.TrainingPlans.InsertOneAsync(
            plan, cancellationToken: TestContext.Current.CancellationToken);
        // #841: ComplianceService reads exclusively from the unified SessionExecutions
        // collection — the retired TrainingCompletions collection is no longer consulted.
        await mongo.SessionExecutions.InsertOneAsync(
            completion, cancellationToken: TestContext.Current.CancellationToken);

        var complianceService = scope.ServiceProvider.GetRequiredService<IComplianceService>();
        var result = await complianceService.CalculateComplianceAsync(
            clientPublicId, mondaySession, mondaySession, TestContext.Current.CancellationToken);

        result.TrainingCompliancePercent.Should().BeGreaterThan(0m,
            "the client completed the only planned session for that day — training compliance must not be 0%");
    }

    // ── past-plan scoring ─────────────────────────────────────────────────────

    /// <summary>A Monday well in the past, so every past-plan window is fixed.</summary>
    private static readonly DateTime PlanStart = new(2025, 3, 3, 0, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task CompletedPlan_ScoresItsOwnLogs_PartlyEatenByShare()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(coach, client, "Completed", NutritionPlanStatus.Completed, [1, 1, 1, 1, 1, 1, 1]);
        plan.DateCompleted = PlanStart.AddDays(6).AddHours(18);
        var halfEaten = plan.Weeks[0].Days[4].Meals[0];
        halfEaten.Foods = [PlanTestHelpers.CreateMealFood(), PlanTestHelpers.CreateMealFood()];
        halfEaten.Foods[0].ItemId = Guid.NewGuid();
        halfEaten.Foods[1].ItemId = Guid.NewGuid();
        var partly = Log(plan, dayIndex: 4);
        partly.EatenAt = null;
        partly.EatenItemIds = [halfEaten.Foods[0].ItemId];

        await InsertAsync([plan], [Log(plan, 0), Log(plan, 1), Log(plan, 2), Log(plan, 3), partly]);

        var item = (await GetPlansAsync(coach, client)).Single();

        item.ResultSummary.CompliancePercent.Should().Be(64.2857m, "4.5 of 7 planned meals were eaten");
    }

    [Fact]
    public async Task ArchivedPlanNeverCompleted_EndsAtTheArchiveDay()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(coach, client, "Archived", NutritionPlanStatus.Archived, [1, 1, 1, 1, 1, 1, 1]);
        plan.DateUpdated = PlanStart.AddDays(2).AddHours(15);

        await InsertAsync([plan], [Log(plan, 0), Log(plan, 1), Log(plan, 4)]);

        var item = (await GetPlansAsync(coach, client)).Single();

        item.ResultSummary.CompliancePercent.Should().Be(66.6667m, "3 meals were planned up to the archive day");
        item.PeriodEnd.Should().BeNull();
    }

    [Fact]
    public async Task PastAndActivePlansWithOverlappingWindows_AreEachScoredFromTheirOwnMeals()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var past = BuildPlan(coach, client, "Past", NutritionPlanStatus.Completed, [1, 1, 1, 1, 1, 1, 1]);
        past.DateCompleted = PlanStart.AddDays(6);
        var active = BuildPlan(coach, client, "Current", NutritionPlanStatus.Active, [1, 1, 1, 1, 1, 1, 1]);

        await InsertAsync(
            [past, active],
            [Log(past, 0), Log(past, 1), .. Enumerable.Range(0, 5).Select(day => Log(active, day))]);

        var items = await GetPlansAsync(coach, client);

        items.Single(p => p.Name == "Past").ResultSummary.CompliancePercent.Should().Be(28.5714m);
        items.Single(p => p.Name == "Current").ResultSummary.CompliancePercent.Should().Be(71.4286m);
    }

    [Fact]
    public async Task PlanCompletedLate_UsesThePlannedWindowForMealsAndWeight()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(coach, client, "Late", NutritionPlanStatus.Completed, [1, 1, 1, 1, 1, 1, 1]);
        plan.DateCompleted = PlanStart.AddDays(20);

        await InsertAsync([plan], [.. Enumerable.Range(0, 7).Select(day => Log(plan, day))]);
        await InsertWeightsAsync(
            client,
            (PlanStart.AddHours(7), 80m),
            (PlanStart.AddDays(6).AddHours(7), 78m),
            (PlanStart.AddDays(12), 70m));

        var item = (await GetPlansAsync(coach, client)).Single();

        item.ResultSummary.CompliancePercent.Should().Be(100m);
        item.ResultSummary.WeightDeltaKg.Should().Be(-2m);
        item.PeriodEnd.Should().Be(PlanStart.AddDays(6), "a plan never ends after its last planned day");
    }

    [Fact]
    public async Task MealAndWeighInLaterOnTheCompletionDay_BothCount()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(coach, client, "Same day", NutritionPlanStatus.Completed, [1, 1, 1, 1, 1, 1, 1]);
        plan.DateCompleted = PlanStart.AddDays(2).AddHours(8);
        // A legacy row without LogDate is found by its EatenAt alone.
        var evening = Log(plan, 2);
        evening.LogDate = default;
        evening.EatenAt = PlanStart.AddDays(2).AddHours(20);

        await InsertAsync([plan], [evening]);
        await InsertWeightsAsync(client, (PlanStart.AddHours(7), 80m), (PlanStart.AddDays(2).AddHours(19), 79m));

        var item = (await GetPlansAsync(coach, client)).Single();

        item.ResultSummary.CompliancePercent.Should().Be(33.3333m);
        item.ResultSummary.WeightDeltaKg.Should().Be(-1m);
        item.PeriodEnd.Should().Be(PlanStart.AddDays(2).AddHours(8), "a plan finished early ends when it was completed");
    }

    [Fact]
    public async Task Percentage_IsNotRoundedSoFarThatTheWholeNumberChanges()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(coach, client, "Rounding", NutritionPlanStatus.Completed, [2, 2, 2, 2, 1, 1, 1]);
        plan.DateCompleted = PlanStart.AddDays(6);

        await InsertAsync([plan], [.. Enumerable.Range(0, 5).Select(day => Log(plan, day))]);

        var percent = (await GetPlansAsync(coach, client)).Single().ResultSummary.CompliancePercent;

        // 5 of 11 is 45.45..., which one decimal would turn into 45.5 and the web into 46.
        Math.Round(percent!.Value, 0, MidpointRounding.AwayFromZero).Should().Be(45m);
    }

    [Fact]
    public async Task RemovedMealsAndUnpublishedWeeks_DoNotChangeThePercentage()
    {
        var (coach, client) = await SetupCoachAndClientAsync();
        var plan = BuildPlan(
            coach, client, "Edited", NutritionPlanStatus.Completed, [1, 1, 1, 1, 1, 1, 1], weekCount: 2);
        plan.Weeks[1].Status = WeekStatus.Draft;
        plan.DateCompleted = PlanStart.AddDays(13);
        var removed = Log(plan, 3);
        removed.MealId = Guid.NewGuid();
        var draftWeek = Log(plan, 0);
        draftWeek.MealId = plan.Weeks[1].Days[0].Meals[0].MealId;
        draftWeek.LogDate = PlanStart.AddDays(7);
        draftWeek.EatenAt = PlanStart.AddDays(7).AddHours(12);

        await InsertAsync([plan], [Log(plan, 0), Log(plan, 1), Log(plan, 2), removed, draftWeek]);

        var item = (await GetPlansAsync(coach, client)).Single();

        item.ResultSummary.CompliancePercent.Should().Be(42.8571m, "3 of the 7 published meals were eaten");
    }

    private async Task<(Actor Coach, Actor Client)> SetupCoachAndClientAsync()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(TestContext.Current.CancellationToken);
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        await TestActors.Link(factory, coach, client)
            .AsRole(UserRole.Nutritionist)
            .CreateAsync(TestContext.Current.CancellationToken);

        return (coach, client);
    }

    /// <summary>A published plan from <see cref="PlanStart"/> with the given number of meals on each day of a week.</summary>
    private static NutritionPlan BuildPlan(
        Actor coach, Actor client, string name, NutritionPlanStatus status, int[] mealsPerDay, int weekCount = 1)
    {
        var plan = PlanTestHelpers.CreatePlan(
            clientId: client.UserId, nutritionistId: coach.UserId, name: name, status: status, weekCount: weekCount);
        plan.Id = ObjectId.GenerateNewId();
        plan.StartDate = PlanStart;

        foreach (var week in plan.Weeks)
        {
            week.Status = WeekStatus.Published;

            foreach (var day in week.Days)
            {
                day.Meals = Enumerable.Range(1, mealsPerDay[day.DayOfWeek - 1])
                    .Select(order => PlanTestHelpers.CreateMeal(order: order))
                    .ToList();
            }
        }

        return plan;
    }

    /// <summary>A row marking the first meal of the given first-week day as eaten.</summary>
    private static MealLog Log(NutritionPlan plan, int dayIndex) => new()
    {
        Id = ObjectId.GenerateNewId(),
        ClientId = plan.ClientId,
        PlanId = plan.ExternalId,
        MealId = plan.Weeks[0].Days[dayIndex].Meals[0].MealId,
        LogDate = PlanStart.AddDays(dayIndex),
        EatenAt = PlanStart.AddDays(dayIndex).AddHours(12),
    };

    private async Task InsertAsync(NutritionPlan[] plans, MealLog[] logs)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();

        await mongo.NutritionPlans.InsertManyAsync(plans, cancellationToken: TestContext.Current.CancellationToken);
        await mongo.MealLogs.InsertManyAsync(logs, cancellationToken: TestContext.Current.CancellationToken);
    }

    private async Task InsertWeightsAsync(Actor client, params (DateTime MeasuredAt, decimal WeightKg)[] weighIns)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        db.BodyMeasurements.AddRange(weighIns.Select(weighIn => new BodyMeasurement
        {
            ClientProfileId = client.ProfileId,
            MeasuredAt = weighIn.MeasuredAt,
            WeightKg = weighIn.WeightKg,
        }));

        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private static async Task<List<PlanItem>> GetPlansAsync(Actor coach, Actor client)
    {
        var response = await coach.Http.GetAsync(
            $"/trainer/clients/{client.PublicId}/plans", TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var body = await response.Content.ReadFromJsonAsync<PlansResponse>(
            JsonOptions, cancellationToken: TestContext.Current.CancellationToken);

        return body!.Plans;
    }

    // ── DTOs for deserialization ──────────────────────────────────────────────

    private record PlansResponse(List<PlanItem> Plans);

    private record PlanItem(
        Guid PlanId,
        string PlanType,
        string Name,
        string Status,
        DateTime? PeriodStart,
        DateTime? PeriodEnd,
        ResultSummary ResultSummary);

    private record ResultSummary(
        int? TotalTrainings,
        int? PrCount,
        decimal? CompliancePercent,
        decimal? WeightDeltaKg);
}
