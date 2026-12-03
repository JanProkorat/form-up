using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Trainers.GetCoachOverview;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.Trainers;

/// <summary>
/// Tests for <c>GET /trainer/overview</c>.
/// </summary>
[Collection(TestCollection.Shard4)]
public class GetCoachOverviewEndpointTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private static int _clientNumber = 1000;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateOnly DaysAgo(int days) => DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-days));

    private static async Task<GetCoachOverviewResponse> GetOverviewAsync(Actor coach)
    {
        var response = await coach.Http.GetAsync("/trainer/overview", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));

        return (await response.Content.ReadFromJsonAsync<GetCoachOverviewResponse>(Json, Ct))!;
    }

    private async Task<Actor> CreateClientAsync(Actor coach, string firstName, string lastName, bool nutrition = true)
    {
        var client = await TestActors.Client(factory).WithName(firstName, lastName).CreateAsync(Ct);
        await TestActors.Link(factory, coach, client)
            .AsRole(UserRole.Nutritionist)
            .CanViewNutritionPlans(nutrition)
            .CreateAsync(Ct);

        return client;
    }

    private async Task AddPaymentAsync(
        Actor coach, Actor client, DateOnly dueDate, ClientPaymentStatus status = ClientPaymentStatus.Requested,
        decimal amount = 1000m, PaymentCurrency currency = PaymentCurrency.CZK)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var assignment = await db.ClientPaymentAssignments.FirstOrDefaultAsync(
            candidate => candidate.ProfessionalProfileId == coach.ProfileId && candidate.ClientProfileId == client.ProfileId, Ct);

        if (assignment is null)
        {
            assignment = new ClientPaymentAssignment
            {
                ProfessionalProfileId = coach.ProfileId,
                ClientProfileId = client.ProfileId,
                ClientNumber = Interlocked.Increment(ref _clientNumber),
            };
            db.ClientPaymentAssignments.Add(assignment);
        }

        db.ClientPayments.Add(new ClientPayment
        {
            ClientPaymentAssignment = assignment,
            ProfessionalProfileId = coach.ProfileId,
            Kind = ClientPaymentKind.OneOff,
            Status = status,
            DueDate = dueDate,
            Amount = amount,
            Currency = currency,
            Title = "Seeded",
        });
        await db.SaveChangesAsync(Ct);
    }

    private async Task AddFormAnswerAsync(
        Actor coach, Actor client, DateTime submittedAt,
        QuestionnaireResponseKind kind = QuestionnaireResponseKind.Questionnaire, bool reviewed = false)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var linkId = await db.ClientProfessionalLinks
            .Where(link => link.ProfessionalProfileId == coach.ProfileId && link.ClientProfileId == client.ProfileId)
            .Select(link => link.Id)
            .FirstAsync(Ct);
        var form = new Questionnaire
        {
            PublicId = Guid.NewGuid(),
            ProfessionalId = coach.UserId,
            Title = "Form",
            IsActive = true,
            Type = QuestionnaireType.Onboarding,
            DateCreated = DateTime.UtcNow,
        };
        db.Questionnaires.Add(form);
        await db.SaveChangesAsync(Ct);

        var builder = EntityBuilder.QuestionnaireResponse
            .ForQuestionnaire(form.Id)
            .OnLink(linkId)
            .FromClient(client.UserId)
            .FromProfessional(coach.UserId)
            .WithStatus(QuestionnaireResponseStatus.Submitted, submittedAt)
            .WithKind(kind);

        if (reviewed)
        {
            builder.ReviewedAt(submittedAt.AddHours(1));
        }

        db.QuestionnaireResponses.Add(builder.Build());
        await db.SaveChangesAsync(Ct);
    }

    private async Task AddConflictAsync(Guid clientUserId, Guid planAuthorId, DateTime createdAt, bool reviewed = false)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.OfflineSyncConflicts.InsertOneAsync(new OfflineSyncConflict
        {
            ExternalId = Guid.NewGuid(),
            ClientId = clientUserId,
            PlanId = Guid.NewGuid(),
            PlanAuthorId = planAuthorId,
            Operation = "LogMealEaten",
            Kind = OfflineSyncConflictKind.PlanChanged,
            MealId = Guid.NewGuid(),
            PlanName = "Plan",
            MealLogged = true,
            DateCreated = createdAt,
            ReviewedAt = reviewed ? createdAt.AddHours(1) : null,
        }, cancellationToken: Ct);
    }

    [Fact]
    public async Task Get_CoachWithoutProfessionalProfile_Returns404()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.ProfessionalProfiles.Where(profile => profile.UserId == coach.UserId).ExecuteDeleteAsync(Ct);
        }

        var response = await coach.Http.GetAsync("/trainer/overview", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Get_WaitingItems_CountsPerRowAndListsLongestWaitingClientsFirstCappedAtThree()
    {
        var coach = await TestActors.Nutritionist(factory).WithPayments().CreateAsync(Ct);
        var ada = await CreateClientAsync(coach, "Ada", "Adams");
        var bob = await CreateClientAsync(coach, "Bob", "Brown");
        var cyd = await CreateClientAsync(coach, "Cyd", "Clark");
        var dee = await CreateClientAsync(coach, "Dee", "Davis");
        var now = DateTime.UtcNow;

        // Ada waits longest in every row and has two items; Dee waits least and falls off the list of three.
        await AddPaymentAsync(coach, ada, DaysAgo(10), amount: 1200m, currency: PaymentCurrency.EUR);
        await AddPaymentAsync(coach, ada, DaysAgo(5));
        await AddPaymentAsync(coach, bob, DaysAgo(8));
        await AddPaymentAsync(coach, cyd, DaysAgo(3));
        await AddPaymentAsync(coach, dee, DaysAgo(1));

        await AddFormAnswerAsync(coach, ada, now.AddDays(-5), QuestionnaireResponseKind.Onboarding);
        await AddFormAnswerAsync(coach, ada, now.AddDays(-2));
        await AddFormAnswerAsync(coach, bob, now.AddDays(-4));
        await AddFormAnswerAsync(coach, cyd, now.AddDays(-3));
        await AddFormAnswerAsync(coach, dee, now.AddDays(-1));

        await AddConflictAsync(ada.UserId, coach.UserId, now.AddDays(-5));
        await AddConflictAsync(ada.UserId, coach.UserId, now.AddDays(-1));
        await AddConflictAsync(bob.UserId, coach.UserId, now.AddDays(-4));
        await AddConflictAsync(cyd.UserId, coach.UserId, now.AddDays(-3));
        await AddConflictAsync(dee.UserId, coach.UserId, now.AddDays(-1));

        var overview = await GetOverviewAsync(coach);

        overview.OverduePayments.Should().NotBeNull();
        overview.OverduePayments!.Count.Should().Be(5);
        overview.OverduePayments.ClientCount.Should().Be(4);
        overview.OverduePayments.Items.Select(item => item.Name).Should().Equal("Ada Adams", "Bob Brown", "Cyd Clark");
        overview.OverduePayments.Items[0].Should().BeEquivalentTo(new CoachOverviewPaymentItem
        {
            ClientId = ada.PublicId,
            Name = "Ada Adams",
            Amount = 1200m,
            Currency = PaymentCurrency.EUR,
            DueDate = DaysAgo(10),
        });

        foreach (var row in new[] { overview.UnseenFormAnswers, overview.OfflineSyncConflicts })
        {
            row.Count.Should().Be(5);
            row.ClientCount.Should().Be(4);
            row.Items.Select(item => item.Name).Should().Equal("Ada Adams", "Bob Brown", "Cyd Clark");
            row.Items[0].ClientId.Should().Be(ada.PublicId);
        }
    }

    [Fact]
    public async Task Get_ItemsThatDoNotWait_AreNotCounted()
    {
        var coach = await TestActors.Nutritionist(factory).WithPayments().CreateAsync(Ct);
        var otherCoach = await TestActors.Nutritionist(factory).WithPayments().CreateAsync(Ct);
        var live = await CreateClientAsync(coach, "Live", "Client");
        var shared = await CreateClientAsync(otherCoach, "Other", "Coachs");
        var ended = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, ended).AsRole(UserRole.Nutritionist).Inactive().CreateAsync(Ct);
        var now = DateTime.UtcNow;

        // One counted item per row on the live client.
        await AddPaymentAsync(coach, live, DaysAgo(2));
        await AddFormAnswerAsync(coach, live, now.AddDays(-2));
        await AddConflictAsync(live.UserId, coach.UserId, now.AddDays(-2));

        // Items that must not count: not overdue, not requested, reviewed, a check-in, and another coach's client.
        await AddPaymentAsync(coach, live, DaysAgo(-3));
        await AddPaymentAsync(coach, live, DaysAgo(4), ClientPaymentStatus.Paid);
        await AddFormAnswerAsync(coach, live, now.AddDays(-3), reviewed: true);
        await AddFormAnswerAsync(coach, live, now.AddDays(-3), QuestionnaireResponseKind.CheckIn);
        await AddConflictAsync(live.UserId, coach.UserId, now.AddDays(-3), reviewed: true);
        await AddConflictAsync(live.UserId, otherCoach.UserId, now.AddDays(-3));
        await AddPaymentAsync(otherCoach, shared, DaysAgo(6));
        await AddFormAnswerAsync(otherCoach, shared, now.AddDays(-6));
        await AddConflictAsync(shared.UserId, otherCoach.UserId, now.AddDays(-6));

        // Everything on a client whose link ended.
        await AddPaymentAsync(coach, ended, DaysAgo(6));
        await AddFormAnswerAsync(coach, ended, now.AddDays(-6));
        await AddConflictAsync(ended.UserId, coach.UserId, now.AddDays(-6));

        var overview = await GetOverviewAsync(coach);

        overview.OverduePayments!.Count.Should().Be(1);
        overview.UnseenFormAnswers.Count.Should().Be(1);
        overview.OfflineSyncConflicts.Count.Should().Be(1);

        foreach (var clientId in new[]
                 {
                     overview.OverduePayments.Items.Single().ClientId,
                     overview.UnseenFormAnswers.Items.Single().ClientId,
                     overview.OfflineSyncConflicts.Items.Single().ClientId,
                 })
        {
            clientId.Should().Be(live.PublicId);
        }
    }

    [Fact]
    public async Task Get_Conflicts_NeedNutritionAccessAndCountLegacyDocumentsWithoutReviewedAt()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(Ct);
        var withAccess = await CreateClientAsync(coach, "With", "Access");
        var withoutAccess = await CreateClientAsync(coach, "Without", "Access", nutrition: false);
        await AddConflictAsync(withAccess.UserId, coach.UserId, DateTime.UtcNow.AddDays(-2));
        await AddConflictAsync(withoutAccess.UserId, coach.UserId, DateTime.UtcNow.AddDays(-2));

        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await AddConflictAsync(withAccess.UserId, coach.UserId, DateTime.UtcNow.AddDays(-1));
            await mongo.OfflineSyncConflicts.UpdateManyAsync(
                Builders<OfflineSyncConflict>.Filter.Eq(conflict => conflict.ClientId, withAccess.UserId),
                Builders<OfflineSyncConflict>.Update.Unset(conflict => conflict.ReviewedAt),
                cancellationToken: Ct);
        }

        var overview = await GetOverviewAsync(coach);

        overview.OfflineSyncConflicts.Count.Should().Be(2);
        overview.OfflineSyncConflicts.ClientCount.Should().Be(1);
        overview.OfflineSyncConflicts.Items.Single().ClientId.Should().Be(withAccess.PublicId);
    }

    [Fact]
    public async Task Get_PlanWithoutPayments_ReturnsNullPaymentsRowAndKeepsTheOthers()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(Ct);
        var client = await CreateClientAsync(coach, "Ada", "Adams");
        await AddPaymentAsync(coach, client, DaysAgo(3));
        await AddFormAnswerAsync(coach, client, DateTime.UtcNow.AddDays(-1));

        var overview = await GetOverviewAsync(coach);

        overview.OverduePayments.Should().BeNull();
        overview.UnseenFormAnswers.Count.Should().Be(1);
    }

    [Fact]
    public async Task Get_NewCoach_ChecklistIsAllFalse()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(Ct);

        var overview = await GetOverviewAsync(coach);

        overview.Checklist.Should().BeEquivalentTo(new CoachOverviewChecklist());
    }

    [Fact]
    public async Task Get_FullySetUpCoach_ChecklistIsAllTrueEvenWhenTheOnlyClientEnded()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(Ct);
        var ended = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, ended).AsRole(UserRole.Nutritionist).Inactive().CreateAsync(Ct);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.ProfessionalProfiles
                .Where(profile => profile.Id == coach.ProfileId)
                .ExecuteUpdateAsync(
                    set => set
                        .SetProperty(profile => profile.AvatarBlobUrl, "https://blob.example/avatar.png")
                        .SetProperty(profile => profile.Bio, "Coach bio")
                        .SetProperty(profile => profile.Specializations, "Strength"),
                    Ct);
            db.CoachPaymentSettings.Add(new CoachPaymentSettings
            {
                ProfessionalProfileId = coach.ProfileId,
                Iban = "CZ6508000000192000145399",
                AccountHolder = "Coach Holder",
            });
            db.CoachPackages.Add(new CoachPackage { ProfessionalProfileId = coach.ProfileId, Name = "Monthly", Price = 1000m });
            await db.SaveChangesAsync(Ct);
        }

        var overview = await GetOverviewAsync(coach);

        overview.Checklist.Should().BeEquivalentTo(new CoachOverviewChecklist
        {
            ProfileComplete = true,
            BankAccountSet = true,
            HasPackage = true,
            HasAnyClient = true,
        });
    }
}
