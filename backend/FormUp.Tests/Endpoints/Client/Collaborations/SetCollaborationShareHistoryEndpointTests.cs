using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.Client.Collaborations;

/// <summary>
/// Integration tests for <c>PUT /client/collaborations/{PublicId}/share-history</c> and the
/// <c>sharesHistory</c> flag on <c>GET /client/collaborations</c>.
/// </summary>
[Collection(TestCollection.Name)]
public class SetCollaborationShareHistoryEndpointTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record CollaborationsBody(List<CollaborationRow> Collaborations);

    private sealed record CollaborationRow(Guid PublicId, bool SharesHistory);

    private async Task<(Actor Coach, Actor Client, Guid LinkId)> LinkedAsync(
        bool shares = false, ConnectionState state = ConnectionState.Connected)
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        var link = TestActors.Link(factory, coach, client).SharingHistory(shares).WithState(state);
        await link.CreateAsync(Ct);

        return (coach, client, link.PublicId);
    }

    private async Task<bool> StoredChoiceAsync(Guid linkId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.ClientProfessionalLinks.AsNoTracking()
            .Where(l => l.PublicId == linkId).Select(l => l.SharesHistory).SingleAsync(Ct);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task Put_OwnActiveLink_Returns204SavesTheChoiceAndAuditsIt(bool before, bool after)
    {
        var (_, client, linkId) = await LinkedAsync(shares: before);

        var response = await client.Http.PutAsJsonAsync(
            $"/client/collaborations/{linkId}/share-history", new { shareHistory = after }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await StoredChoiceAsync(linkId)).Should().Be(after);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var audit = await db.AuditLogs.AsNoTracking().SingleAsync(
            entry => entry.EntityId == linkId && entry.EntityType == nameof(ClientProfessionalLink), Ct);
        audit.UserId.Should().Be(client.UserId);
        audit.Action.Should().Be("Update");
        audit.OldValues.Should().Contain(before ? "true" : "false");
        audit.NewValues.Should().Contain(after ? "true" : "false");
    }

    [Fact]
    public async Task Put_AnotherClientsLink_Returns404AndChangesNothing()
    {
        var (_, _, linkId) = await LinkedAsync();
        var stranger = await TestActors.Client(factory).CreateAsync(Ct);

        var response = await stranger.Http.PutAsJsonAsync(
            $"/client/collaborations/{linkId}/share-history", new { shareHistory = true }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await StoredChoiceAsync(linkId)).Should().BeFalse();
    }

    [Fact]
    public async Task Put_EndedLink_Returns404()
    {
        var (_, client, linkId) = await LinkedAsync(state: ConnectionState.Ended);

        var response = await client.Http.PutAsJsonAsync(
            $"/client/collaborations/{linkId}/share-history", new { shareHistory = true }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await StoredChoiceAsync(linkId)).Should().BeFalse();
    }

    [Fact]
    public async Task Put_ShareHistoryMissing_Returns400()
    {
        var (_, client, linkId) = await LinkedAsync();

        var response = await client.Http.PutAsJsonAsync(
            $"/client/collaborations/{linkId}/share-history", new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await StoredChoiceAsync(linkId)).Should().BeFalse();
    }

    [Fact]
    public async Task GetAll_ReturnsTheStoredChoicePerCollaboration()
    {
        var (_, client, sharedLinkId) = await LinkedAsync(shares: true);
        var otherCoach = await TestActors.Nutritionist(factory).CreateAsync(Ct);
        var privateLink = TestActors.Link(factory, otherCoach, client).AsRole(UserRole.Nutritionist);
        await privateLink.CreateAsync(Ct);

        var body = await (await client.Http.GetAsync("/client/collaborations", Ct))
            .Content.ReadFromJsonAsync<CollaborationsBody>(cancellationToken: Ct);

        body!.Collaborations.Single(c => c.PublicId == sharedLinkId).SharesHistory.Should().BeTrue();
        body.Collaborations.Single(c => c.PublicId == privateLink.PublicId).SharesHistory.Should().BeFalse();
    }
}
