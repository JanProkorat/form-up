using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.NutritionPlans.PublishWeek;
using FormUp.Application.Features.NutritionPlans.UpdatePlan;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.NutritionPlans;

/// <summary>
/// Real-database tests that a completed or archived nutrition plan is read-only.
/// </summary>
[Collection(TestCollection.Name)]
public class ClosedNutritionPlanWriteTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    [Theory]
    [InlineData(NutritionPlanStatus.Completed)]
    [InlineData(NutritionPlanStatus.Archived)]
    public async Task Save_ClosedPlan_Returns400AndStoresNothing(NutritionPlanStatus status)
    {
        var (coach, plan) = await SeedAsync(status, WeekStatus.Published);
        var request = new UpdatePlanRequest
        {
            PlanId = plan.ExternalId,
            Name = "Renamed",
            Version = plan.Version,
            StartDate = plan.StartDate,
            Weeks = [new UpdateWeekRequest { WeekNumber = 1 }]
        };

        await AssertRefusedAsync(plan, () =>
            coach.Http.PutAsJsonAsync($"/nutrition/plans/{plan.ExternalId}", request, Ct));
    }

    [Theory]
    [InlineData(NutritionPlanStatus.Completed)]
    [InlineData(NutritionPlanStatus.Archived)]
    public async Task Publish_ClosedPlan_Returns400AndStoresNothing(NutritionPlanStatus status)
    {
        var (coach, plan) = await SeedAsync(status, WeekStatus.Published, WeekStatus.Draft);

        await AssertRefusedAsync(plan, () => coach.Http.PostAsync(
            $"/nutrition/plans/{plan.ExternalId}/weeks/2/publish",
            new StringContent("{}", Encoding.UTF8, "application/json"), Ct));
    }

    [Theory]
    [InlineData(NutritionPlanStatus.Completed)]
    [InlineData(NutritionPlanStatus.Archived)]
    public async Task Publish_PlanClosedBetweenFetchAndWrite_Returns409AndKeepsIt(NutritionPlanStatus status)
    {
        var (coach, plan) = await SeedAsync(NutritionPlanStatus.Active, WeekStatus.Draft);

        // The capability check runs after the fetch, so validation still sees the plan as Active.
        var links = Substitute.For<IClientLinkAuthorizationService>();
        links.GetCapabilitiesByClientUserIdAsync(coach.UserId, plan.ClientId, Arg.Any<CancellationToken>())
            .Returns(async _ =>
            {
                await Mongo.NutritionPlans.UpdateOneAsync(
                    p => p.ExternalId == plan.ExternalId,
                    Builders<NutritionPlan>.Update.Set(p => p.Status, status).Inc(p => p.Version, 1),
                    cancellationToken: Ct);
                return (LinkCapabilities?)new LinkCapabilities(true, true);
            });

        using var scope = factory.Services.CreateScope();
        var body = new MemoryStream();
        var endpoint = Factory.Create<PublishWeekEndpoint>(
            context =>
            {
                context.Request.HttpContext.User = new ClaimsPrincipal(new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(coach.UserId, AppRoles.Nutritionist)));
                context.Response.Body = body;
            },
            Mongo,
            scope.ServiceProvider.GetRequiredService<IApplicationDbContext>(),
            Substitute.For<INotificationService>(),
            Substitute.For<IRealtimeNotifier>(),
            new PlanConcurrencyGuard(),
            links);

        await endpoint.HandleAsync(new PublishWeekRequest { PlanId = plan.ExternalId, WeekNumber = 1 }, Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(409);
        Encoding.UTF8.GetString(body.ToArray()).Should().Contain("PLAN_VERSION_CONFLICT");
        var stored = await FindAsync(plan.ExternalId);
        stored.Status.Should().Be(status);
        stored.Version.Should().Be(plan.Version + 1);
        stored.Weeks[0].Status.Should().Be(WeekStatus.Draft);
    }

    /// <summary>Seeds a linked nutritionist's plan with one week per status, starting in a future week.</summary>
    private async Task<(Actor Coach, NutritionPlan Plan)> SeedAsync(
        NutritionPlanStatus status, params WeekStatus[] weeks)
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, coach, client).AsRole(UserRole.Nutritionist).CreateAsync(Ct);

        var today = DateTime.SpecifyKind(DateTime.UtcNow.Date, DateTimeKind.Utc);
        var plan = new NutritionPlan
        {
            ExternalId = Guid.NewGuid(),
            NutritionistId = coach.UserId,
            ClientId = client.UserId,
            Name = "Plan",
            Status = status,
            StartDate = today.AddDays(14 - (((int)today.DayOfWeek + 6) % 7)),
            Version = 1,
            DateCreated = DateTime.UtcNow,
            Weeks = weeks.Select((week, index) => new PlanWeek
            {
                WeekNumber = index + 1,
                Status = week,
                DatePublished = week == WeekStatus.Published ? DateTime.UtcNow.AddDays(-1) : null
            }).ToList()
        };
        await Mongo.NutritionPlans.InsertOneAsync(plan, cancellationToken: Ct);
        return (coach, plan);
    }

    private async Task<NutritionPlan> FindAsync(Guid planId) =>
        await Mongo.NutritionPlans.Find(p => p.ExternalId == planId).FirstAsync(Ct);

    private async Task AssertRefusedAsync(NutritionPlan plan, Func<Task<HttpResponseMessage>> send)
    {
        var before = (await FindAsync(plan.ExternalId)).ToJson();

        var response = await send();

        var body = await response.Content.ReadAsStringAsync(Ct);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest, body);
        body.Should().Contain("PLAN_NOT_ACTIVE");
        (await FindAsync(plan.ExternalId)).ToJson().Should().Be(before);
    }
}
