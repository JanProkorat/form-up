using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.CreateTrainingPlan;

namespace FormUp.Tests.Validators;

/// <summary>
/// Unit tests for the difficulty and training-days rules of <see cref="CreateTrainingPlanValidator"/>.
/// </summary>
public class CreateTrainingPlanValidatorTests
{
    private readonly CreateTrainingPlanValidator _validator = new();

    private static CreateTrainingPlanRequest Request(ExerciseDifficulty? difficulty, List<int>? trainingDays) => new()
    {
        ClientId = Guid.NewGuid(),
        Name = "Test Plan",
        Difficulty = difficulty,
        TrainingDays = trainingDays
    };

    [Fact]
    public void Validate_ValidDifficultyAndDays_Passes()
    {
        _validator.TestValidate(Request(ExerciseDifficulty.Advanced, [7, 1])).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    [InlineData(3, 3)]
    public void Validate_InvalidTrainingDays_FailsWithOutOfRange(params int[] days)
    {
        _validator.TestValidate(Request(null, [.. days])).Errors.Should()
            .Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_UndefinedDifficulty_FailsWithOutOfRange()
    {
        _validator.TestValidate(Request((ExerciseDifficulty)99, null)).Errors.Should()
            .Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }
}
