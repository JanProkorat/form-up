using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.NutritionPlanTemplates.SearchTemplates;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

public class SearchNutritionPlanTemplatesValidatorTests
{
    private readonly SearchNutritionPlanTemplatesValidator _validator = new();

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    public void Validate_MealsPerDayItemNotPositive_FailsWithOutOfRange(int mealsPerDay)
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { MealsPerDay = [3, mealsPerDay] });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WeekCountItemNotPositive_FailsWithOutOfRange(int weekCount)
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { WeekCounts = [weekCount, 4] });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_EmptyLists_Passes()
    {
        _validator.TestValidate(new SearchNutritionPlanTemplatesRequest()).IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_PositiveNumericLists_Passes()
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { MealsPerDay = [1, 6], WeekCounts = [1, 12] });

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_TooManyMealsPerDayValues_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { MealsPerDay = Enumerable.Repeat(3, 21).ToList() });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_TooManyWeekCountValues_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { WeekCounts = Enumerable.Repeat(2, 21).ToList() });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_UnknownGoalItem_Fails()
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { Goals = [PrimaryGoal.LoseFat, (PrimaryGoal)999] });

        result.Errors.Should().ContainSingle();
    }

    [Fact]
    public void Validate_UnknownUsageItem_Fails()
    {
        var result = _validator.TestValidate(
            new SearchNutritionPlanTemplatesRequest { Usages = [(NutritionTemplateUsage)99] });

        result.Errors.Should().ContainSingle();
    }

    [Fact]
    public void Validate_MoreGoalsThanEnumSize_Fails()
    {
        var goals = Enumerable.Repeat(PrimaryGoal.LoseFat, Enum.GetValues<PrimaryGoal>().Length + 1).ToList();

        var result = _validator.TestValidate(new SearchNutritionPlanTemplatesRequest { Goals = goals });

        result.Errors.Should().ContainSingle().Which.ErrorMessage.Should().Contain("Too many Goals");
    }

    [Fact]
    public void Validate_MoreUsagesThanEnumSize_Fails()
    {
        var usages = Enumerable.Repeat(NutritionTemplateUsage.InUse, 3).ToList();

        var result = _validator.TestValidate(new SearchNutritionPlanTemplatesRequest { Usages = usages });

        result.Errors.Should().ContainSingle().Which.ErrorMessage.Should().Contain("Too many Usages");
    }

    [Fact]
    public void Validate_BothUsagesAndKnownGoals_Passes()
    {
        var result = _validator.TestValidate(new SearchNutritionPlanTemplatesRequest
        {
            Goals = [PrimaryGoal.LoseFat, PrimaryGoal.GainMuscle],
            Usages = [NutritionTemplateUsage.InUse, NutritionTemplateUsage.NotInUse]
        });

        result.IsValid.Should().BeTrue();
    }
}
