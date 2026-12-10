using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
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
    public void MultiValueFilters_PassValidation()
    {
        _validator.TestValidate(new SearchSessionTemplatesRequest
        {
            Difficulties = [ExerciseDifficulty.Beginner, ExerciseDifficulty.Advanced],
            BodyParts = [MuscleGroup.Chest, MuscleGroup.Back],
            Formats = [WorkoutFormat.Standard],
            Durations = [SessionDurationRange.UpTo30, SessionDurationRange.Over60]
        }).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void UndefinedFilterValues_FailWithOutOfRangeCode()
    {
        var result = _validator.TestValidate(new SearchSessionTemplatesRequest
        {
            Difficulties = [(ExerciseDifficulty)99],
            BodyParts = [(MuscleGroup)999],
            Formats = [(WorkoutFormat)99],
            Durations = [(SessionDurationRange)99]
        });

        result.Errors.Should().HaveCount(4).And.OnlyContain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void FilterListsOverCap_FailWithOutOfRangeCode()
    {
        var result = _validator.TestValidate(new SearchSessionTemplatesRequest
        {
            Difficulties = Enumerable.Repeat(ExerciseDifficulty.Beginner, Enum.GetValues<ExerciseDifficulty>().Length + 1).ToList(),
            BodyParts = Enumerable.Repeat(MuscleGroup.Chest, Enum.GetValues<MuscleGroup>().Length + 1).ToList(),
            Formats = Enumerable.Repeat(WorkoutFormat.Standard, Enum.GetValues<WorkoutFormat>().Length + 1).ToList(),
            Durations = Enumerable.Repeat(SessionDurationRange.UpTo30, Enum.GetValues<SessionDurationRange>().Length + 1).ToList()
        });

        result.Errors.Should().HaveCount(4).And.OnlyContain(e => e.ErrorCode == ErrorCodes.OutOfRange);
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
