using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="SearchSessionTemplatesValidator"/>.
/// </summary>
public class SearchSessionTemplatesValidatorTests
{
    private readonly SearchSessionTemplatesValidator _validator = new();

    [Fact]
    public void Defaults_PassValidation()
    {
        _validator.TestValidate(new SearchSessionTemplatesRequest()).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void MinMinutesAboveMaxMinutes_FailsWithOutOfRangeCode()
    {
        var result = _validator.TestValidate(new SearchSessionTemplatesRequest { MinMinutes = 60, MaxMinutes = 30 });

        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void MinMinutesEqualToMaxMinutes_PassesValidation()
    {
        _validator.TestValidate(new SearchSessionTemplatesRequest { MinMinutes = 30, MaxMinutes = 30 })
            .ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(0, 20)]
    [InlineData(1, 0)]
    [InlineData(1, 101)]
    public void PagingOutOfRange_FailsWithOutOfRangeCode(int page, int pageSize)
    {
        var result = _validator.TestValidate(new SearchSessionTemplatesRequest { Page = page, PageSize = pageSize });

        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void OutOfEnumOwner_FailsWithOutOfRangeCode()
    {
        var result = _validator.TestValidate(new SearchSessionTemplatesRequest { Owner = (SessionOwnerTab)99 });

        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }
}
