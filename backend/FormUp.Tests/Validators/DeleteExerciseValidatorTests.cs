using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Exercises.DeleteExercise;

namespace FormUp.Tests.Validators;

/// <summary>
/// Rule coverage for <see cref="DeleteExerciseValidator"/>.
/// </summary>
public class DeleteExerciseValidatorTests
{
    private static readonly DeleteExerciseValidator Validator = new();

    [Theory]
    [InlineData(null)]
    [InlineData(PublicWorkoutResolution.MakeWorkoutsPrivate)]
    [InlineData(PublicWorkoutResolution.RemoveFromWorkouts)]
    public void Validate_KnownOrAbsentResolution_Passes(PublicWorkoutResolution? resolution)
    {
        Validator.TestValidate(new DeleteExerciseRequest { ExerciseId = Guid.NewGuid(), Version = 1, PublicWorkoutResolution = resolution })
            .ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_UnknownResolution_Fails()
    {
        var result = Validator.TestValidate(new DeleteExerciseRequest
        {
            ExerciseId = Guid.NewGuid(),
            Version = 1,
            PublicWorkoutResolution = (PublicWorkoutResolution)99,
        });

        result.IsValid.Should().BeFalse();
    }
}
