using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlans.DeleteTrainingPlan;
using FormUp.Application.Features.TrainingPlans.UnpublishTrainingWeek;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Proves on real MongoDB that the delete and unpublish write filters refuse a plan changed after it was read.
/// </summary>
[Collection(TestCollection.Name)]
public class TrainingPlanWriteRaceIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Delete_PlanChangedAfterItWasRead_Returns409AndKeepsIt()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(
            coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(14), WeekStatus.Draft);
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        using var scope = factory.Services.CreateScope();
        var services = scope.ServiceProvider;

        var endpoint = Factory.Create<DeleteTrainingPlanEndpoint>(
            context => Prepare(context, coach),
            TrainingPlanSeeds.Mongo(factory),
            services.GetRequiredService<IApplicationDbContext>(),
            TimeProvider.System,
            services.GetRequiredService<IClientLinkAuthorizationService>(),
            ChangingThePlan(plan, Builders<TrainingPlan>.Update.Inc(p => p.Version, 1)));

        await endpoint.HandleAsync(new DeleteTrainingPlanRequest { PlanId = plan.ExternalId }, Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(409);
        (await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId)).Should().NotBeNull();
    }

    [Fact]
    public async Task Unpublish_AnotherWeekPublishedAfterTheRead_Returns409AndStoresNothing()
    {
        var (coach, client) = await TrainingPlanSeeds.LinkedPairAsync(factory);
        var plan = TrainingPlanSeeds.Plan(
            coach, client, TrainingPlanSeeds.CurrentMonday().AddDays(14), WeekStatus.Published, WeekStatus.Draft);
        await TrainingPlanSeeds.InsertAsync(factory, plan);

        using var scope = factory.Services.CreateScope();
        var services = scope.ServiceProvider;

        var endpoint = Factory.Create<UnpublishTrainingWeekEndpoint>(
            context => Prepare(context, coach),
            TrainingPlanSeeds.Mongo(factory),
            services.GetRequiredService<IApplicationDbContext>(),
            ChangingThePlan(plan, Builders<TrainingPlan>.Update.Set("weeks.1.status", WeekStatus.Published.ToString())),
            Substitute.For<IRealtimeNotifier>(),
            new PlanConcurrencyGuard(),
            services.GetRequiredService<IClientLinkAuthorizationService>(),
            TimeProvider.System);

        await endpoint.HandleAsync(
            new UnpublishTrainingWeekRequest { PlanId = plan.ExternalId, WeekNumber = 1 }, Ct);

        endpoint.HttpContext.Response.StatusCode.Should().Be(409);
        var stored = await TrainingPlanSeeds.FindAsync(factory, plan.ExternalId);
        stored!.Status.Should().Be(TrainingPlanStatus.Active);
        stored.Weeks[0].Status.Should().Be(WeekStatus.Published);
    }

    private static void Prepare(Microsoft.AspNetCore.Http.DefaultHttpContext context, Actor coach)
    {
        context.Request.HttpContext.User = new ClaimsPrincipal(
            new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(coach.UserId, AppRoles.Trainer)));
        context.Response.Body = new MemoryStream();
    }

    /// <summary>A lock service that changes the stored plan when asked, which is between the read and the write.</summary>
    private ISessionLockService ChangingThePlan(TrainingPlan plan, UpdateDefinition<TrainingPlan> change)
    {
        var lockService = TrainingPlanTestHelpers.CreateNoOpLockService();

        lockService.GetStateAsync(Arg.Any<IEnumerable<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(async _ =>
            {
                await TrainingPlanSeeds.Mongo(factory).TrainingPlans.UpdateOneAsync(
                    p => p.ExternalId == plan.ExternalId, change, cancellationToken: Ct);
                return (IReadOnlyList<SessionLock>)Array.Empty<SessionLock>();
            });

        return lockService;
    }
}
