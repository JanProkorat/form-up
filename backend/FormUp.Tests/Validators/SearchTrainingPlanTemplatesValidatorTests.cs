using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Unit tests for <see cref="SearchTrainingPlanTemplatesValidator"/>. Asserts on error codes,
/// never on <c>PropertyName</c>.
/// </summary>
public class SearchTrainingPlanTemplatesValidatorTests
{
    private readonly SearchTrainingPlanTemplatesValidator _validator = new();

    [Fact]
    public void Validate_NoFilters_Passes()
    {
        _validator.TestValidate(new SearchTrainingPlanTemplatesRequest()).IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(1)]
    [InlineData(7)]
    public void Validate_DaysPerWeekInRange_Passes(int daysPerWeek)
    {
        _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { DaysPerWeek = daysPerWeek })
            .IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    public void Validate_DaysPerWeekOutOfRange_FailsWithOutOfRange(int daysPerWeek)
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { DaysPerWeek = daysPerWeek });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_MinWeeksBelowOne_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { MinWeeks = 0 });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_MaxWeeksBelowOne_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { MaxWeeks = 0 });

        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_MinWeeksGreaterThanMaxWeeks_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { MinWeeks = 6, MaxWeeks = 4 });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_MinWeeksEqualToMaxWeeks_Passes()
    {
        _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { MinWeeks = 4, MaxWeeks = 4 })
            .IsValid.Should().BeTrue();
    }
}
