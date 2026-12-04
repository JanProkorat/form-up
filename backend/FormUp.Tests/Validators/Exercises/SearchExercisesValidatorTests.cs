using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Exercises.SearchExercises;

namespace FormUp.Tests.Validators.Exercises;

/// <summary>
/// Rule coverage for <see cref="SearchExercisesValidator"/>.
/// </summary>
public class SearchExercisesValidatorTests
{
    private static readonly SearchExercisesValidator Validator = new();

    [Fact]
    public void Validate_Defaults_Passes()
    {
        Validator.TestValidate(new SearchExercisesRequest()).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_AllFilters_Passes()
    {
        var request = new SearchExercisesRequest
        {
            Query = "row",
            BodyPart = MuscleGroup.Hips,
            Equipment = ExerciseEquipment.RowingMachine,
            Category = ExerciseCategory.Core,
            Difficulty = ExerciseDifficulty.Advanced,
            Owner = ExerciseVisibility.Shared,
        };

        Validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(0, 20)]
    [InlineData(1, 0)]
    [InlineData(1, 101)]
    public void Validate_PageOrPageSizeOutOfRange_Fails(int page, int pageSize)
    {
        var result = Validator.TestValidate(new SearchExercisesRequest { Page = page, PageSize = pageSize });

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_UndefinedEnumFilters_Fail()
    {
        var result = Validator.TestValidate(new SearchExercisesRequest
        {
            BodyPart = (MuscleGroup)99,
            Equipment = (ExerciseEquipment)99,
            Category = (ExerciseCategory)99,
            Difficulty = (ExerciseDifficulty)99,
            Owner = (ExerciseVisibility)99,
        });

        result.ShouldHaveValidationErrorFor(x => x.BodyPart);
        result.ShouldHaveValidationErrorFor(x => x.Equipment);
        result.ShouldHaveValidationErrorFor(x => x.Category);
        result.ShouldHaveValidationErrorFor(x => x.Difficulty);
        result.ShouldHaveValidationErrorFor(x => x.Owner);
    }
}
