using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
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

    [Fact]
    public void Validate_MultiValueFilters_Pass()
    {
        _validator.TestValidate(new SearchTrainingPlanTemplatesRequest
        {
            Goals = [TrainingTemplateGoal.Strength, TrainingTemplateGoal.LoseFat],
            Difficulties = [ExerciseDifficulty.Beginner],
            Lengths = [TrainingTemplateLengthRange.UpTo4, TrainingTemplateLengthRange.Over12],
            DaysPerWeek = [1, 7],
            Usages = [TrainingTemplateUsage.InUse, TrainingTemplateUsage.NotInUse]
        }).IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    public void Validate_DaysPerWeekOutOfRange_FailsWithOutOfRange(int daysPerWeek)
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { DaysPerWeek = [daysPerWeek] });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_MoreThanSevenDaysPerWeek_FailsWithOutOfRange()
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest { DaysPerWeek = [1, 2, 3, 4, 5, 6, 7, 1] });

        result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_UndefinedEnumsAndOverCapLists_Fail()
    {
        var result = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest
        {
            Goals = [(TrainingTemplateGoal)99],
            Difficulties = [(ExerciseDifficulty)99],
            Lengths = [(TrainingTemplateLengthRange)99],
            Usages = [(TrainingTemplateUsage)99]
        });

        result.Errors.Should().HaveCount(4);

        var overCap = _validator.TestValidate(new SearchTrainingPlanTemplatesRequest
        {
            Goals = Enumerable.Repeat(TrainingTemplateGoal.Strength, Enum.GetValues<TrainingTemplateGoal>().Length + 1).ToList(),
            Difficulties = Enumerable.Repeat(ExerciseDifficulty.Beginner, Enum.GetValues<ExerciseDifficulty>().Length + 1).ToList(),
            Lengths = Enumerable.Repeat(TrainingTemplateLengthRange.UpTo4, Enum.GetValues<TrainingTemplateLengthRange>().Length + 1).ToList()
        });

        overCap.Errors.Should().HaveCount(3);
    }
}
