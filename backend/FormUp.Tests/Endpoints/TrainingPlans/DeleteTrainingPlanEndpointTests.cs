using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using MongoDB.Driver;
using NSubstitute;
using FormUp.Application.Features.TrainingPlans.DeleteTrainingPlan;
using FormUp.Tests.Endpoints;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// Tests for <see cref="DeleteTrainingPlanEndpoint"/>.
/// </summary>
public class DeleteTrainingPlanEndpointTests
{
    private readonly Guid _trainerId = Guid.NewGuid();

    [Fact]
    public async Task HandleAsync_OwnPlan_Returns204()
    {
        var planId = Guid.NewGuid();
        var plan = TrainingPlanTestHelpers.CreatePlan(externalId: planId, trainerId: _trainerId);
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);

        var ep = Factory.Create<DeleteTrainingPlanEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo,
            new FormUp.Tests.Builders.MockDbBuilder().Build(),
            TimeProvider.System,
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await ep.HandleAsync(new DeleteTrainingPlanRequest { PlanId = planId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(204);
    }

    [Fact]
    public async Task HandleAsync_PlanChangedBeforeTheDelete_Returns409()
    {
        var plan = TrainingPlanTestHelpers.CreatePlan(trainerId: _trainerId);
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);
        var nothingDeleted = Substitute.For<DeleteResult>();
        nothingDeleted.DeletedCount.Returns(0);
        mongo.TrainingPlans.DeleteOneAsync(Arg.Any<FilterDefinition<TrainingPlan>>(), Arg.Any<CancellationToken>())
            .Returns(nothingDeleted);

        var ep = Factory.Create<DeleteTrainingPlanEndpoint>(
            ctx =>
            {
                ctx.Request.HttpContext.User = new ClaimsPrincipal(
                    new ClaimsIdentity(
                        EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
                ctx.Response.Body = new MemoryStream();
            },
            mongo,
            new FormUp.Tests.Builders.MockDbBuilder().Build(),
            TimeProvider.System,
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await ep.HandleAsync(new DeleteTrainingPlanRequest { PlanId = plan.ExternalId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);
    }

    [Fact]
    public async Task HandleAsync_NotOwner_Returns404()
    {
        var plan = TrainingPlanTestHelpers.CreatePlan(trainerId: Guid.NewGuid());
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);

        var ep = Factory.Create<DeleteTrainingPlanEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo,
            new FormUp.Tests.Builders.MockDbBuilder().Build(),
            TimeProvider.System,
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await ep.HandleAsync(new DeleteTrainingPlanRequest { PlanId = plan.ExternalId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }

    /// <summary>
    /// Deny-path test for the link-authorization guard itself (not authorship). The plan is
    /// owned by the caller, but the caller's link to the plan's client no longer grants training
    /// access — this must still 404, distinct from <see cref="HandleAsync_NotOwner_Returns404"/>
    /// which denies on authorship. If <see cref="IClientLinkAuthorizationService"/> were removed
    /// from this guard, this test would regress to 204.
    /// </summary>
    [Fact]
    public async Task HandleAsync_NotLinkedToClient_Returns404()
    {
        var planId = Guid.NewGuid();
        var plan = TrainingPlanTestHelpers.CreatePlan(externalId: planId, trainerId: _trainerId);
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);

        var ep = Factory.Create<DeleteTrainingPlanEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo,
            new FormUp.Tests.Builders.MockDbBuilder().Build(),
            TimeProvider.System,
            TrainingPlanTestHelpers.CreateDenyingLinkAuthorizationService(),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await ep.HandleAsync(new DeleteTrainingPlanRequest { PlanId = planId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }

    /// <summary>
    /// Flag-inversion deny test: the link is active and exists, but grants only the nutrition
    /// domain. A "no link" deny test cannot detect a guard that checks the wrong flag, since
    /// both flags are absent either way — this pins the guard to
    /// <c>CanViewTrainingPlans</c> specifically.
    /// </summary>
    [Fact]
    public async Task HandleAsync_LinkGrantsOnlyNutrition_Returns404()
    {
        var planId = Guid.NewGuid();
        var plan = TrainingPlanTestHelpers.CreatePlan(externalId: planId, trainerId: _trainerId);
        var mongo = TrainingPlanTestHelpers.CreateMockMongo(plan);

        var ep = Factory.Create<DeleteTrainingPlanEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            mongo,
            new FormUp.Tests.Builders.MockDbBuilder().Build(),
            TimeProvider.System,
            EndpointTestHelpers.CreateGrantingLinkAuthorizationService(
                canViewNutritionPlans: true, canViewTrainingPlans: false),
            TrainingPlanTestHelpers.CreateNoOpLockService());

        await ep.HandleAsync(new DeleteTrainingPlanRequest { PlanId = planId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }
}
