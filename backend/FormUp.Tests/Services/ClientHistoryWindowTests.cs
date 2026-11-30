using FluentAssertions;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Services;

namespace FormUp.Tests.Services;

/// <summary>
/// Unit tests for the pure rules of <see cref="ClientHistoryWindow"/>: which timestamp starts the window and
/// when a row falls inside it. The database-backed predicates are covered by the integration tests.
/// </summary>
public class ClientHistoryWindowTests
{
    private static readonly DateTime First = new(2026, 1, 10, 8, 0, 0, DateTimeKind.Utc);

    private static ClientProfessionalLink Link(bool shares, DateTime? first, DateTime? activated = null) => new()
    {
        SharesHistory = shares,
        FirstActivatedAtUtc = first,
        ActivatedAtUtc = activated,
        DateCreated = First.AddDays(30),
    };

    [Fact]
    public void FromLink_NotShared_CutsOffAtTheFirstActivation()
    {
        var window = ClientHistoryWindow.FromLink(Link(shares: false, First));

        window.VisibleFromUtc.Should().Be(First);
        window.Includes(First.AddSeconds(-1)).Should().BeFalse();
        window.Includes(First).Should().BeTrue();
    }

    [Fact]
    public void FromLink_Shared_HasNoCutoff()
    {
        var window = ClientHistoryWindow.FromLink(Link(shares: true, First));

        window.VisibleFromUtc.Should().BeNull();
        window.Includes(First.AddYears(-5)).Should().BeTrue();
    }

    [Fact]
    public void FromLink_ReactivatedLink_KeepsTheFirstActivationNotTheCurrentOne()
    {
        var window = ClientHistoryWindow.FromLink(Link(shares: false, First, activated: First.AddDays(200)));

        window.LinkStartUtc.Should().Be(First);
    }

    [Fact]
    public void FromLink_NoFirstActivation_FallsBackToTheRowCreationTime()
    {
        var link = Link(shares: false, first: null, activated: First.AddDays(5));

        ClientHistoryWindow.FromLink(link).LinkStartUtc.Should().Be(link.DateCreated);
    }

    [Fact]
    public void IncludesDay_NotShared_ComparesCalendarDays()
    {
        var window = ClientHistoryWindow.FromLink(Link(shares: false, First));

        window.IncludesDay(First.Date).Should().BeTrue("a log from the day of the link counts as after it");
        window.IncludesDay(First.Date.AddDays(-1)).Should().BeFalse();
    }

    [Fact]
    public void Closed_IncludesNothing()
    {
        ClientHistoryWindow.Closed.Includes(DateTime.UtcNow.AddYears(50)).Should().BeFalse();
    }
}
