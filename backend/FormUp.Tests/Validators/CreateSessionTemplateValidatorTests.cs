using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.SessionTemplates.CreateSessionTemplate;
using FormUp.Application.Features.SessionTemplates.Shared;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="CreateSessionTemplateValidator"/> — in particular the order-base
/// asymmetry pinned by issue #860's design review: <see cref="TrainingWorkout.Order"/> is
/// 0-based, standalone <see cref="SessionExercise.Order"/> is validated &gt;= 1, and both share
/// ONE combined-distinct check keyed to <see cref="ErrorCodes.TrainingDuplicateSessionOrder"/> —
/// mirroring <c>UpdateTrainingPlanValidator</c> exactly.
/// </summary>
public class CreateSessionTemplateValidatorTests
{
    private readonly CreateSessionTemplateValidator _validator = new();

    private static SessionExercise MakeExercise(int order = 1) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Back Squat",
        Order = order
    };

    private static TrainingWorkout MakeWorkout(int order = 0, List<SessionExercise>? exercises = null) => new()
    {
        WorkoutId = Guid.NewGuid(),
        Order = order,
        Name = "Main",
        Exercises = exercises ?? [MakeExercise()]
    };

    private static CreateSessionTemplateRequest ValidRequest() => new()
    {
        Name = "Push Day",
        Difficulty = ExerciseDifficulty.Beginner,
        Workouts = [MakeWorkout()]
    };

    [Fact]
    public void ValidRequest_PassesValidation()
    {
        var result = _validator.TestValidate(ValidRequest());
        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("Slots")]
    [InlineData("SupersetGroup")]
    [InlineData("RepsMax")]
    [InlineData("Goal")]
    public void WorkoutTemplateOnlyField_OnSessionTemplate_FailsWithNotAllowedCode(string field)
    {
        var req = ValidRequest();
        var exercise = req.Workouts[0].Exercises[0];
        exercise.Sets = [new ExerciseSet { SetNumber = 1, Reps = 5 }];

        switch (field)
        {
            case "Slots":
                exercise.Slots = [1];
                break;
            case "SupersetGroup":
                exercise.SupersetGroup = 1;
                break;
            case "Goal":
                exercise.Goal = "Max calories";
                break;
            default:
                exercise.Sets[0].RepsMax = 8;
                break;
        }

        _validator.TestValidate(req).Errors.Should()
            .Contain(e => e.ErrorCode == ErrorCodes.WorkoutFormatFieldNotAllowed && e.ErrorMessage.Contains(field));
    }

    [Fact]
    public void WorkoutTemplateOnlyField_OnStandaloneExercise_FailsWithNotAllowedCode()
    {
        var req = ValidRequest();
        req.StandaloneExercises = [MakeExercise(order: 1)];
        req.StandaloneExercises[0].SupersetGroup = 1;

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
    public void Difficulty_OutOfEnum_FailsWithOutOfRangeCode()
    {
        var req = ValidRequest();
        req.Difficulty = (ExerciseDifficulty)99;

        var result = _validator.TestValidate(req);
        result.ShouldHaveValidationErrorFor(x => x.Difficulty).WithErrorCode(ErrorCodes.OutOfRange);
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
        // An empty session opens the editor, so blocks are optional.
        var req = ValidRequest();
        req.Workouts = [];
        req.StandaloneExercises = [];

        _validator.TestValidate(req).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void WorkoutSource_PointingAtNoBlock_FailsWithOutOfRangeCode()
    {
        var req = ValidRequest();
        req.WorkoutSources = [new SessionWorkoutSourceInput { WorkoutId = Guid.NewGuid(), SourceWorkoutId = Guid.NewGuid() }];

        _validator.TestValidate(req).Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void WorkoutSource_TwoLinksForOneBlock_FailsWithOutOfRangeCode()
    {
        var req = ValidRequest();
        var blockId = req.Workouts[0].WorkoutId;
        req.WorkoutSources =
        [
            new SessionWorkoutSourceInput { WorkoutId = blockId, SourceWorkoutId = Guid.NewGuid() },
            new SessionWorkoutSourceInput { WorkoutId = blockId, SourceWorkoutId = Guid.NewGuid() }
        ];

        _validator.TestValidate(req).Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void WorkoutSource_OneLinkPerBlock_PassesValidation()
    {
        var req = ValidRequest();
        req.WorkoutSources = [new SessionWorkoutSourceInput { WorkoutId = req.Workouts[0].WorkoutId, SourceWorkoutId = Guid.NewGuid() }];

        _validator.TestValidate(req).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void OnlyStandaloneExercises_NoWorkouts_PassesValidation()
    {
        // #857 phase 3a parity: a lone standalone exercise is a complete, valid template.
        var req = ValidRequest();
        req.Workouts = [];
        req.StandaloneExercises = [MakeExercise(order: 1)];

        var result = _validator.TestValidate(req);
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void DuplicateOrder_WithinWorkouts_FailsWithWorkoutOrderDuplicateCode()
    {
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(order: 0), MakeWorkout(order: 0)];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.WorkoutOrderDuplicate);
    }

    [Fact]
    public void DuplicateOrder_AcrossWorkoutAndStandaloneExercise_FailsWithTrainingDuplicateSessionOrderCode()
    {
        // The property this test pins: a workout's 0-based Order and a standalone exercise's
        // 1-based Order share ONE ordering sequence. Workout Order=0 colliding with a
        // standalone exercise's Order... note SessionExercise.Order is validated >= 1, so the
        // realistic collision is a workout at Order=1 vs a standalone exercise at Order=1.
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(order: 1)];
        req.StandaloneExercises = [MakeExercise(order: 1)];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.TrainingDuplicateSessionOrder);
    }

    [Fact]
    public void StandaloneExerciseOrderZero_FailsWithOutOfRangeCode()
    {
        // Standalone exercise Order is validated >= 1 — matches UpdateSessionExerciseRequest.Order.
        var req = ValidRequest();
        req.StandaloneExercises = [MakeExercise(order: 0)];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void WorkoutOrderZero_IsLegal_0Based()
    {
        // TrainingWorkout.Order is documented 0-based — no minimum-value rule applies to it,
        // matching UpdateTrainingPlanValidator (which also has no min-value rule on workout Order).
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(order: 0)];

        var result = _validator.TestValidate(req);
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void WorkoutName_Empty_FailsWithRequiredCode()
    {
        var req = ValidRequest();
        req.Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Order = 0, Name = "", Exercises = [MakeExercise()] }];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.Required);
    }

    [Fact]
    public void NestedExercise_MissingExerciseExternalId_FailsWithRequiredCode()
    {
        var req = ValidRequest();
        req.Workouts = [MakeWorkout(exercises: [new SessionExercise { ExerciseExternalId = Guid.Empty, ExerciseName = "X", Order = 1 }])];

        var result = _validator.TestValidate(req);
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.Required);
    }
}
