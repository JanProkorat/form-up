using FormUp.Application.Features.SessionTemplates.DeleteSessionTemplate;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="DeleteSessionTemplateValidator"/>.
/// </summary>
public class DeleteSessionTemplateValidatorTests
{
    private readonly DeleteSessionTemplateValidator _validator = new();

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void VersionBelowOne_Fails(int version)
    {
        var result = _validator.TestValidate(new DeleteSessionTemplateRequest { TemplateId = Guid.NewGuid(), Version = version });

        result.Errors.Should().NotBeEmpty();
    }

    [Fact]
    public void ValidRequest_Passes()
    {
        _validator.TestValidate(new DeleteSessionTemplateRequest { TemplateId = Guid.NewGuid(), Version = 1 })
            .ShouldNotHaveAnyValidationErrors();
    }
}
