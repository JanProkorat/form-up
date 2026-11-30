using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Trainers.GetClientProgress;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using NSubstitute;

namespace FormUp.Tests.Endpoints.Trainers;

/// <summary>
/// Unit tests for <see cref="GetClientProgressEndpoint"/>.
///
/// Product-lockstep note (#840): <see cref="GetClientProgressEndpoint"/> now takes an
/// <see cref="IApplicationDbContext"/> dependency to resolve <c>req.ClientId</c>
/// (ClientProfile.PublicId) to ApplicationUser.Id before calling
/// <see cref="IComplianceService"/> — Mongo documents are keyed on UserId, not PublicId.
/// This was already correctly wired in the endpoint; these tests only needed updating to
/// supply the new constructor dependency and to stub/assert ComplianceService calls with
/// the resolved UserId rather than the route's PublicId.
/// </summary>
public class GetClientProgressEndpointTests
{
    private readonly Guid _trainerId = Guid.NewGuid();
    private readonly Guid _clientId = Guid.NewGuid();
    private readonly Guid _clientUserId = Guid.NewGuid();
    private readonly IComplianceService _complianceService = Substitute.For<IComplianceService>();
    private readonly IAuditService _audit = Substitute.For<IAuditService>();

    /// <summary>
    /// Creates an <see cref="IClientLinkAuthorizationService"/> mock configured to return the
    /// specified link status. GetClientProgressEndpoint is deliberately dual-readable by Trainers
    /// and Nutritionists, so either flag admits the caller — but the endpoint reads the flags
    /// themselves via <see cref="IClientLinkAuthorizationService.GetCapabilitiesByClientPublicIdAsync"/>
    /// so it can shape the response body per domain, not merely decide who may reach it. These
    /// tests default to both flags: their subject is the progress computation, not the gate. The
    /// per-domain body filtering is asserted end-to-end against real data in
    /// <c>CrossDomainPlanAccessTests</c>.
    /// </summary>
    private static IClientLinkAuthorizationService CreateLinkAuthorizationService(
        bool hasLink,
        bool canViewNutritionPlans = true,
        bool canViewTrainingPlans = true)
    {
        var service = Substitute.For<IClientLinkAuthorizationService>();
        service.GetCapabilitiesByClientPublicIdAsync(
                Arg.Any<Guid>(), Arg.Any<Guid>(), Arg.Any<CancellationToken>())
            .Returns(hasLink
                ? new LinkCapabilities(canViewNutritionPlans, canViewTrainingPlans)
                : null);
        return service;
    }

    /// <summary>
    /// Builds the endpoint's own <see cref="IApplicationDbContext"/> dependency, seeded with
    /// a ClientProfile resolving <see cref="_clientId"/> (PublicId) to <see cref="_clientUserId"/>.
    /// </summary>
    private IApplicationDbContext CreateDb() =>
        new MockDbBuilder()
            .With(EntityBuilder.ClientProfile.WithPublicId(_clientId).WithUserId(_clientUserId).Build())
            .Build();

    [Fact]
    public async Task HandleAsync_ActiveLink_ReturnsProgress()
    {
        // Arrange
        var linkAuthorizationService = CreateLinkAuthorizationService(hasLink: true);
        var db = CreateDb();

        _complianceService.CalculateComplianceAsync(
                _clientUserId, Arg.Any<DateTime>(), Arg.Any<DateTime>(), Arg.Any<CancellationToken>(), Arg.Any<Guid?>())
            .Returns(new ComplianceResult
            {
                CompliancePercent = 75m,
                MealsPlanned = 12,
                MealsLogged = 9
            });

        // The discipline overload — the endpoint no longer calls the one that hard-codes the
        // combined figure, since that returned a streak weighted by the domain a single-flag
        // caller's link denies.
        _complianceService.CalculateStreakAsync(
                _clientUserId, Arg.Any<ComplianceDiscipline>(), Arg.Any<CancellationToken>(), Arg.Any<Guid?>())
            .Returns(4);

        _complianceService.CalculateAverageMacrosAsync(
                _clientUserId, Arg.Any<DateTime>(), Arg.Any<DateTime>(), Arg.Any<CancellationToken>(),
                Arg.Any<FormUp.Application.Domain.Services.ClientHistoryWindow?>(), Arg.Any<Guid?>())
            .Returns(new NutrientTotals
            {
                Kcal = 1800,
                Protein = 130,
                Carbs = 200,
                Fat = 60
            });

        var ep = Factory.Create<GetClientProgressEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            _complianceService, linkAuthorizationService, _audit, db);

        // Act
        await ep.HandleAsync(new GetClientProgressRequest
        {
            ClientId = _clientId
        }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(200);
        ep.Response.CompliancePercent.Should().Be(75m);
        ep.Response.MealsPlanned.Should().Be(12);
        ep.Response.MealsLogged.Should().Be(9);
        ep.Response.CurrentStreak.Should().Be(4);
        ep.Response.AverageDailyMacros.Kcal.Should().Be(1800);
        ep.Response.AverageDailyMacros.Protein.Should().Be(130);

        // Verify audit was logged with the route's PublicId (audit target, unaffected by #840)
        await _audit.Received(1).LogAsync(
            _trainerId,
            "Read",
            "ClientProgress",
            _clientId,
            Arg.Any<string?>(),
            Arg.Any<string?>(),
            Arg.Any<string?>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HandleAsync_NoLink_Returns404()
    {
        // Arrange — no active link
        var linkAuthorizationService = CreateLinkAuthorizationService(hasLink: false);
        var db = CreateDb();

        var ep = Factory.Create<GetClientProgressEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer))),
            _complianceService, linkAuthorizationService, _audit, db);

        // Act
        await ep.HandleAsync(new GetClientProgressRequest
        {
            ClientId = _clientId
        }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }

}
