using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Client.Invites.Accept;
using FormUp.Tests.Builders;
using Microsoft.AspNetCore.Identity;
using NSubstitute;

namespace FormUp.Tests.Endpoints.Client.Invites;

/// <summary>
/// Tests for <see cref="AcceptClientInviteEndpoint"/>, in particular the
/// IDOR guard that scopes the invite lookup to the caller's own email
/// (issue #654).
/// </summary>
public class AcceptClientInviteEndpointTests
{
    private readonly INotificationService _notificationService = Substitute.For<INotificationService>();
    private readonly IRealtimeNotifier _notifier = Substitute.For<IRealtimeNotifier>();
    private readonly IAuditService _audit = Substitute.For<IAuditService>();
    private readonly IConversationSeedService _conversationSeedService = Substitute.For<IConversationSeedService>();
    private readonly UserManager<ApplicationUser> _userManager = EndpointTestHelpers.CreateFakeUserManager();

    private static ApplicationUser CreateUser(Guid id, string email) => new()
    {
        Id = id,
        Email = email,
        NormalizedEmail = email.ToUpperInvariant(),
        FirstName = "Anna",
        LastName = "Novakova"
    };

    private AcceptClientInviteEndpoint CreateEndpoint(
        Guid callerId,
        FormUp.Application.Infrastructure.Data.IApplicationDbContext db) =>
        Factory.Create<AcceptClientInviteEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(callerId, AppRoles.Client))),
            db, _userManager, _notificationService, _notifier, _audit, _conversationSeedService, TimeProvider.System,
            EndpointTestHelpers.CreateInviteTermsApplier(db));

    [Fact]
    public async Task Accept_ByRecipient_Returns204_AndMarksAccepted()
    {
        // Arrange
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            // Different casing than the caller's NormalizedEmail — must still match.
            Email = "Client@Example.com",
            Status = PendingInviteStatus.Pending
        };

        var db = new MockDbBuilder()
            .With(clientUser)
            .With(professionalProfile)
            .With(invite)
            .Build();

        var ep = CreateEndpoint(clientId, db);

        // Act
        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(204);
        invite.Status.Should().Be(PendingInviteStatus.Accepted);
        await _notifier.Received(1).NotifyAsync(
            professionalProfile.UserId, "inviteaccepted", Arg.Any<object>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Accept_NewLink_StartsPrivateWithFirstActivation()
    {
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client-private@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "client-private@example.com",
            Status = PendingInviteStatus.Pending
        };
        var db = new MockDbBuilder()
            .With(clientUser)
            .With(professionalProfile)
            .With(invite)
            .Build();

        var ep = CreateEndpoint(clientId, db);

        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        db.ClientProfessionalLinks.Received(1).Add(Arg.Is<ClientProfessionalLink>(
            link => !link.SharesHistory && link.FirstActivatedAtUtc != null));
    }

    [Fact]
    public async Task Accept_ByNonRecipient_Returns404_AndDoesNotAcceptOrNotify()
    {
        // Arrange — attacker knows the invite GUID but the invite belongs to a different email.
        var attackerId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var attacker = CreateUser(attackerId, "attacker@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "victim@example.com",
            Status = PendingInviteStatus.Pending
        };

        var db = new MockDbBuilder()
            .With(attacker)
            .With(professionalProfile)
            .With(invite)
            .Build();

        var ep = CreateEndpoint(attackerId, db);

        // Act
        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        // Assert — 404, not 403: must not confirm the GUID exists (no enumeration oracle),
        // and the real recipient's invite must survive untouched.
        ep.HttpContext.Response.StatusCode.Should().Be(404);
        invite.Status.Should().Be(PendingInviteStatus.Pending);
        await _notifier.DidNotReceiveWithAnyArgs().NotifyAsync(default, default!, default!, TestContext.Current.CancellationToken);
    }

    [Theory]
    [InlineData(PendingInviteStatus.Accepted)]
    [InlineData(PendingInviteStatus.Declined)]
    [InlineData(PendingInviteStatus.Cancelled)]
    public async Task Accept_NonPendingInvite_Returns404_AndKeepsStatus(PendingInviteStatus status)
    {
        var clientId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = Guid.NewGuid(),
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "client@example.com",
            Status = status
        };

        var db = new MockDbBuilder().With(clientUser).With(professionalProfile).With(invite).Build();
        var ep = CreateEndpoint(clientId, db);

        await ep.HandleAsync(new AcceptClientInviteRequest { Id = invite.PublicId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
        invite.Status.Should().Be(status);
    }

    [Fact]
    public async Task Accept_WithInviteMessage_EnsuresInvitedEventWithMessage_ThenWritesAccepted()
    {
        // Arrange — invite carries a personal message from the professional (#768).
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "client@example.com",
            Message = "Welcome aboard, looking forward to working with you!",
            Status = PendingInviteStatus.Pending
        };

        var db = new MockDbBuilder()
            .With(clientUser)
            .With(professionalProfile)
            .With(invite)
            .Build();

        var ep = CreateEndpoint(clientId, db);

        // Act
        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(204);
        await _conversationSeedService.Received(1).AppendCooperationEventAsync(
            professionalProfile.UserId, clientId, professionalProfile.UserId,
            ChatEventType.Invited, inviteId, invite.Message,
            createConversationIfMissing: true, Arg.Any<CancellationToken>());
        await _conversationSeedService.Received(1).AppendCooperationEventAsync(
            professionalProfile.UserId, clientId, clientId,
            ChatEventType.Accepted, inviteId, null,
            createConversationIfMissing: true, Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Accept_WithoutInviteMessage_StillWritesInvitedAndAcceptedEvents()
    {
        // Arrange — invite has no message; the Invited event is still ensured (banner
        // only) and Accepted is still written — only the message text is null now.
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");
        var professionalProfile = new ProfessionalProfile { Id = 1, PublicId = Guid.NewGuid(), UserId = Guid.NewGuid() };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "client@example.com",
            Status = PendingInviteStatus.Pending
        };

        var db = new MockDbBuilder()
            .With(clientUser)
            .With(professionalProfile)
            .With(invite)
            .Build();

        var ep = CreateEndpoint(clientId, db);

        // Act
        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(204);
        await _conversationSeedService.Received(1).AppendCooperationEventAsync(
            professionalProfile.UserId, clientId, professionalProfile.UserId,
            ChatEventType.Invited, inviteId, null,
            createConversationIfMissing: true, Arg.Any<CancellationToken>());
        await _conversationSeedService.Received(1).AppendCooperationEventAsync(
            professionalProfile.UserId, clientId, clientId,
            ChatEventType.Accepted, inviteId, null,
            createConversationIfMissing: true, Arg.Any<CancellationToken>());
    }

    /// <summary>
    /// The PendingInvite carries an explicit RequestedScope stamped at invite-creation
    /// time (#917) — the accept flow must honor it instead of re-deriving both flags
    /// from the professional's current held roles, even though the professional holds
    /// both roles here.
    /// </summary>
    [Fact]
    public async Task Accept_InviteCarriesExplicitScope_HonorsStoredScopeOverHeldRoles()
    {
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");
        var professionalUserId = Guid.NewGuid();
        var professionalUser = CreateUser(professionalUserId, "pro@example.com");
        var professionalProfile = new ProfessionalProfile
        {
            Id = 1, PublicId = Guid.NewGuid(), UserId = professionalUserId, User = professionalUser
        };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = professionalProfile.Id,
            ProfessionalProfile = professionalProfile,
            Email = "client@example.com",
            Status = PendingInviteStatus.Pending,
            RequestedScope = LinkCapabilityScope.NutritionOnly
        };

        var db = new MockDbBuilder()
            .With(clientUser)
            .With(professionalProfile)
            .With(invite)
            .Build();

        _userManager.FindByIdAsync(professionalUserId.ToString()).Returns(professionalUser);
        _userManager.GetRolesAsync(professionalUser).Returns(["Trainer", "Nutritionist"]);

        var ep = CreateEndpoint(clientId, db);

        await ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(204);
        db.ClientProfessionalLinks.Received(1).Add(Arg.Is<ClientProfessionalLink>(
            l => l.CanViewNutritionPlans && !l.CanViewTrainingPlans));
    }

    /// <summary>
    /// A client may hold at most one active coach per profession (#980). A different
    /// professional already holds an active link with CanViewNutritionPlans — accepting
    /// this invite would occupy the same slot with a second nutritionist.
    /// </summary>
    [Fact]
    public async Task Accept_ClientHasActiveNutritionistLink_AnotherNutritionistInviteAccepted_Returns400WithErrorCode()
    {
        var clientId = Guid.NewGuid();
        var inviteId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client-occupied@example.com");

        var occupyingProfessionalUserId = Guid.NewGuid();
        var occupyingProfessionalProfile = new ProfessionalProfile
        {
            Id = 1, PublicId = Guid.NewGuid(), UserId = occupyingProfessionalUserId
        };
        var clientProfile = new ClientProfile { Id = 1, UserId = clientId };
        var occupyingLink = EntityBuilder.ClientProfessionalLink
            .WithClientProfile(clientProfile)
            .WithProfessionalProfile(occupyingProfessionalProfile)
            .WithCanViewNutritionPlans(true)
            .WithCanViewTrainingPlans(false)
            .Build();

        var invitingProfessionalUserId = Guid.NewGuid();
        var invitingProfessionalUser = CreateUser(invitingProfessionalUserId, "inviting-nutritionist@example.com");
        var invitingProfessionalProfile = new ProfessionalProfile
        {
            Id = 2, PublicId = Guid.NewGuid(), UserId = invitingProfessionalUserId, User = invitingProfessionalUser
        };
        var invite = new PendingInvite
        {
            PublicId = inviteId,
            ProfessionalProfileId = invitingProfessionalProfile.Id,
            ProfessionalProfile = invitingProfessionalProfile,
            Email = "client-occupied@example.com",
            Status = PendingInviteStatus.Pending
        };

        var db = new MockDbBuilder()
            .With(clientUser)
            .With(clientProfile)
            .With(occupyingProfessionalProfile)
            .With(invitingProfessionalProfile)
            .With(occupyingLink)
            .With(invite)
            .Build();

        _userManager.FindByIdAsync(invitingProfessionalUserId.ToString()).Returns(invitingProfessionalUser);
        _userManager.GetRolesAsync(invitingProfessionalUser).Returns(["Nutritionist"]);

        var ep = CreateEndpoint(clientId, db);

        var act = () => ep.HandleAsync(new AcceptClientInviteRequest { Id = inviteId }, TestContext.Current.CancellationToken);

        var exception = await act.Should().ThrowAsync<ValidationFailureException>();
        exception.Which.Failures.Should().ContainSingle(
            f => f.ErrorCode == ErrorCodes.ProfessionAlreadyOccupied);
        invite.Status.Should().Be(PendingInviteStatus.Pending);
        db.ClientProfessionalLinks.DidNotReceive().Add(Arg.Any<ClientProfessionalLink>());
    }

    [Fact]
    public async Task Accept_UnknownOrAlreadyAcceptedInvite_Returns404()
    {
        // Arrange — existing behavior preserved: unknown GUID or already-consumed invite is 404.
        var clientId = Guid.NewGuid();
        var clientUser = CreateUser(clientId, "client@example.com");

        var db = new MockDbBuilder().With(clientUser).Build();
        var ep = CreateEndpoint(clientId, db);

        // Act
        await ep.HandleAsync(new AcceptClientInviteRequest { Id = Guid.NewGuid() }, TestContext.Current.CancellationToken);

        // Assert
        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }
}
