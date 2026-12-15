using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.SessionTemplates.UpdateSessionTemplate;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="UpdateSessionTemplateValidator"/> — mirrors
/// <see cref="CreateSessionTemplateValidatorTests"/>'s ordering-rule coverage. Both validators now
/// share their full rule set via <c>SessionTemplateRuleSet</c> (#892); the mutation matrix in
/// <see cref="TrainingContentRuleSetMutationMatrixTests"/> covers the rule families this class does
/// not (WOD bounds, RestSeconds, set caps and per-set bounds).
/// </summary>
public class UpdateSessionTemplateValidatorTests
{
    private readonly UpdateSessionTemplateValidator _validator = new();

    private static SessionExercise MakeExercise(int order = 1) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Back Squat",
        Order = order
    };

    private static TrainingWorkout MakeWorkout(int order = 0) => new()
    {
        WorkoutId = Guid.NewGuid(),
        Order = order,
        Name = "Main",
        Exercises = [MakeExercise()]
    };

    private static UpdateSessionTemplateRequest ValidRequest() => new()
    {
        TemplateId = Guid.NewGuid(),
        Name = "Push Day",
        Difficulty = ExerciseDifficulty.Beginner,
        Workouts = [MakeWorkout()],
        Version = 1
    };

    [Fact]
    public void ValidRequest_PassesValidation()
    {
        var result = _validator.TestValidate(ValidRequest());
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Slots_OnSessionTemplate_FailsWithNotAllowedCode()
    {
        var req = ValidRequest();
        req.Workouts[0].Exercises[0].Slots = [1];

        _validator.TestValidate(req).Errors.Should()
            .Contain(e => e.ErrorCode == ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    [Theory]
    [InlineData(1000, true)]
    [InlineData(1001, false)]
    public void Notes_Length_Boundary(int length, bool valid)
    {
        var req = ValidRequest();
        req.Notes = new string('n', length);

        var result = _validator.TestValidate(req);

        if (valid)
        {
            result.IsValid.Should().BeTrue();
        }
        else
        {
            result.Errors.Should().ContainSingle(e => e.ErrorCode == ErrorCodes.OutOfRange);
        }
    }

    [Fact]
    public void Name_Empty_FailsWithRequiredCode()
    {
        var req = ValidRequest();
        req.Name = "";

        var result = _validator.TestValidate(req);
        result.ShouldHaveValidationErrorFor(x => x.Name).WithErrorCode(ErrorCodes.Required);
    }

    [Fact]
    public void Visibility_OutOfEnum_FailsWithOutOfRangeCode()
    {
        var req = ValidRequest();
        req.Visibility = (LibraryVisibility)99;

        var result = _validator.TestValidate(req);
        result.ShouldHaveValidationErrorFor(x => x.Visibility).WithErrorCode(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void NoWorkoutsAndNoStandaloneExercises_PassesValidation()
    {
        // An empty session is a valid save: the editor can clear every block.
        var req = ValidRequest();
        req.Workouts = [];
        req.StandaloneExercises = [];

        _validator.TestValidate(req).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void DuplicateOrder_AcrossWorkoutAndStandaloneExercise_FailsWithTrainingDuplicateSessionOrderCode()
    {
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(order: 1)];
        req.StandaloneExercises = [MakeExercise(order: 1)];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.TrainingDuplicateSessionOrder);
    }

    [Fact]
    public void StandaloneExerciseOrderZero_FailsWithOutOfRangeCode()
    {
        var req = ValidRequest();
        req.StandaloneExercises = [MakeExercise(order: 0)];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void WorkoutOrderZero_IsLegal_0Based()
    {
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(order: 0)];

        var result = _validator.TestValidate(req);
        result.IsValid.Should().BeTrue();
    }
}
