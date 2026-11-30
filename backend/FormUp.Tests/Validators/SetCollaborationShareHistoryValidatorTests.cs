using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Features.Client.Collaborations.SetShareHistory;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="SetCollaborationShareHistoryValidator"/>.
/// </summary>
public class SetCollaborationShareHistoryValidatorTests
{
    private readonly SetCollaborationShareHistoryValidator _validator = new();

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Validate_ExplicitChoice_Passes(bool choice)
    {
        var result = _validator.TestValidate(new SetCollaborationShareHistoryRequest { ShareHistory = choice });

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_MissingChoice_FailsWithRequiredMessage()
    {
        var result = _validator.TestValidate(new SetCollaborationShareHistoryRequest { ShareHistory = null });

        result.Errors.Should().ContainSingle().Which.ErrorMessage.Should().Be("ShareHistory is required.");
    }
}
