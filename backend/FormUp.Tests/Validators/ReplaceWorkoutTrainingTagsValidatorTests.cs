using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Features.TrainingTags.ReplaceWorkoutTrainingTags;

namespace FormUp.Tests.Validators;

/// <summary>
/// Rule-by-rule tests for <see cref="ReplaceWorkoutTrainingTagsValidator"/>.
/// </summary>
public class ReplaceWorkoutTrainingTagsValidatorTests
{
    private readonly ReplaceWorkoutTrainingTagsValidator _validator = new();

    [Fact]
    public void Validate_EmptyTagList_Passes()
    {
        var result = _validator.TestValidate(new ReplaceWorkoutTrainingTagsRequest { WorkoutId = Guid.NewGuid() });

        result.ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_EmptyWorkoutId_Fails()
    {
        var result = _validator.TestValidate(new ReplaceWorkoutTrainingTagsRequest());

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_MoreThanTwentyTags_Fails()
    {
        var result = _validator.TestValidate(new ReplaceWorkoutTrainingTagsRequest
        {
            WorkoutId = Guid.NewGuid(),
            TagIds = Enumerable.Range(0, 21).Select(_ => Guid.NewGuid()).ToList()
        });

        result.ShouldHaveValidationErrorFor(x => x.TagIds);
    }

    [Fact]
    public void Validate_EmptyTagId_Fails()
    {
        var result = _validator.TestValidate(new ReplaceWorkoutTrainingTagsRequest
        {
            WorkoutId = Guid.NewGuid(),
            TagIds = [Guid.Empty]
        });

        result.ShouldHaveValidationErrorFor(x => x.TagIds);
    }
}
