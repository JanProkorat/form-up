using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;

namespace FormUp.Tests.Validators;

/// <summary>
/// Unit tests for <see cref="UpdateTrainingPlanValidator"/>'s duplicate-order rule (#857
/// AC bullet 5): standalone exercises and workouts share ONE ordering sequence within a
/// session, so a duplicate <c>Order</c> across the two lists must be rejected with the stable
/// <see cref="ErrorCodes.TrainingDuplicateSessionOrder"/> code.
/// </summary>
/// <remarks>
/// Asserts on <c>ErrorCode</c>/<c>ErrorMessage</c>, never on <c>PropertyName</c> — the rule is
/// declared via <c>session.RuleFor(s => s).Must(...).WithName("Order")</c> (a whole-object rule
/// with an explicit name override, not a direct property selector), and this repo's app-booting
/// tests install a global camelCasing <c>PropertyNameResolver</c> that only takes effect once
/// the full test host has spun up — a bare validator-only test run (as here) sees the raw
/// FluentValidation default instead, so a <c>PropertyName</c> assertion that happens to pass in
/// isolation can flake under the full suite. <c>ErrorCode</c>/<c>ErrorMessage</c> are stable
/// regardless of which resolver is active.
/// </remarks>
public class UpdateTrainingPlanValidatorTests
{
    private readonly UpdateTrainingPlanValidator _validator = new();

    /// <summary>
    /// Builds an otherwise-valid request with a single session carrying one workout (holding one
    /// nested exercise) and one standalone exercise, so the two <c>Order</c> values under test
    /// can be varied independently.
    /// </summary>
    private static UpdateTrainingPlanRequest BuildRequest(int workoutOrder, int standaloneExerciseOrder) => new()
    {
        PlanId = Guid.NewGuid(),
        Name = "Test Plan",
        Version = 1,
        Weeks =
        [
            new UpdateTrainingWeekRequest
            {
                WeekNumber = 1,
                Sessions =
                [
                    new UpdateSessionRequest
                    {
                        SessionId = Guid.NewGuid(),
                        DayOfWeek = 1,
                        Name = "Push Day",
                        Order = 1,
                        Workouts =
                        [
                            new UpdateTrainingWorkoutRequest
                            {
                                WorkoutId = Guid.NewGuid(),
                                Order = workoutOrder,
                                Name = "Main",
                                Exercises =
                                [
                                    new UpdateSessionExerciseRequest
                                    {
                                        ExerciseId = Guid.NewGuid(),
                                        ExerciseExternalId = Guid.NewGuid(),
                                        ExerciseName = "Push-up",
                                        Order = 1
                                    }
                                ]
                            }
                        ],
                        StandaloneExercises =
                        [
                            new UpdateSessionExerciseRequest
                            {
                                ExerciseId = Guid.NewGuid(),
                                ExerciseExternalId = Guid.NewGuid(),
                                ExerciseName = "Plank",
                                Order = standaloneExerciseOrder
                            }
                        ]
                    }
                ]
            }
        ]
    };

    [Fact]
    public void Validate_DuplicateOrderAcrossStandaloneExerciseAndWorkout_FailsWithDuplicateSessionOrderCode()
    {
        // The workout (Order = 1) and the standalone exercise (Order = 1) collide — they share
        // one ordering sequence within the session (#857 phase 3a).
        var result = _validator.TestValidate(BuildRequest(workoutOrder: 1, standaloneExerciseOrder: 1));

        result.Errors.Should().Contain(error =>
            error.ErrorCode == ErrorCodes.TrainingDuplicateSessionOrder &&
            error.ErrorMessage ==
                "Duplicate Order values are not allowed across a session's standalone exercises and workouts.");
    }

    [Fact]
    public void Validate_DistinctOrderAcrossStandaloneExerciseAndWorkout_Passes()
    {
        var result = _validator.TestValidate(BuildRequest(workoutOrder: 0, standaloneExerciseOrder: 1));

        result.Errors.Should().NotContain(error => error.ErrorCode == ErrorCodes.TrainingDuplicateSessionOrder);
        result.IsValid.Should().BeTrue();
    }

    /// <summary>
    /// Builds an otherwise-valid request with a single session carrying no workouts and no
    /// standalone exercises — used to exercise the at-least-one-workout-or-exercise rule.
    /// </summary>
    private static UpdateTrainingPlanRequest BuildRequestWithEmptySession() => new()
    {
        PlanId = Guid.NewGuid(),
        Name = "Test Plan",
        Version = 1,
        Weeks =
        [
            new UpdateTrainingWeekRequest
            {
                WeekNumber = 1,
                Sessions =
                [
                    new UpdateSessionRequest
                    {
                        SessionId = Guid.NewGuid(),
                        DayOfWeek = 1,
                        Name = "Rest Day",
                        Order = 1,
                        Workouts = [],
                        StandaloneExercises = []
                    }
                ]
            }
        ]
    };

    [Fact]
    public void Validate_SessionWithNoWorkoutsAndNoExercises_FailsWithWorkoutsRequiredCode()
    {
        var result = _validator.TestValidate(BuildRequestWithEmptySession());

        result.Errors.Should().Contain(error =>
            error.ErrorCode == ErrorCodes.WorkoutsRequired &&
            error.ErrorMessage == "A session must have at least one workout or standalone exercise.");
    }

    /// <summary>
    /// Builds an otherwise-valid request with a single session carrying two workouts, whose
    /// <c>Order</c> values are controlled independently — used to exercise the within-workouts
    /// duplicate-order rule (distinct from the cross-shape <see cref="ErrorCodes.TrainingDuplicateSessionOrder"/>
    /// rule covered above).
    /// </summary>
    private static UpdateTrainingPlanRequest BuildRequestWithTwoWorkouts(int firstWorkoutOrder, int secondWorkoutOrder) => new()
    {
        PlanId = Guid.NewGuid(),
        Name = "Test Plan",
        Version = 1,
        Weeks =
        [
            new UpdateTrainingWeekRequest
            {
                WeekNumber = 1,
                Sessions =
                [
                    new UpdateSessionRequest
                    {
                        SessionId = Guid.NewGuid(),
                        DayOfWeek = 1,
                        Name = "Push Day",
                        Order = 1,
                        Workouts =
                        [
                            new UpdateTrainingWorkoutRequest
                            {
                                WorkoutId = Guid.NewGuid(),
                                Order = firstWorkoutOrder,
                                Name = "Main",
                                Exercises =
                                [
                                    new UpdateSessionExerciseRequest
                                    {
                                        ExerciseId = Guid.NewGuid(),
                                        ExerciseExternalId = Guid.NewGuid(),
                                        ExerciseName = "Push-up",
                                        Order = 1
                                    }
                                ]
                            },
                            new UpdateTrainingWorkoutRequest
                            {
                                WorkoutId = Guid.NewGuid(),
                                Order = secondWorkoutOrder,
                                Name = "Accessory",
                                Exercises =
                                [
                                    new UpdateSessionExerciseRequest
                                    {
                                        ExerciseId = Guid.NewGuid(),
                                        ExerciseExternalId = Guid.NewGuid(),
                                        ExerciseName = "Dip",
                                        Order = 1
                                    }
                                ]
                            }
                        ],
                        StandaloneExercises = []
                    }
                ]
            }
        ]
    };

    [Fact]
    public void Validate_DuplicateOrderWithinSessionWorkouts_FailsWithWorkoutOrderDuplicateCode()
    {
        var result = _validator.TestValidate(BuildRequestWithTwoWorkouts(firstWorkoutOrder: 0, secondWorkoutOrder: 0));

        result.Errors.Should().Contain(error =>
            error.ErrorCode == ErrorCodes.WorkoutOrderDuplicate &&
            error.ErrorMessage == "Duplicate Order values are not allowed within a session's workouts.");
    }

    [Fact]
    public void Validate_DistinctOrderWithinSessionWorkouts_Passes()
    {
        var result = _validator.TestValidate(BuildRequestWithTwoWorkouts(firstWorkoutOrder: 0, secondWorkoutOrder: 1));

        result.Errors.Should().NotContain(error => error.ErrorCode == ErrorCodes.WorkoutOrderDuplicate);
    }

    // ── Plan settings, week note and exercise structure ──────────────────────

    private static UpdateTrainingPlanRequest ValidRequest() => BuildRequest(workoutOrder: 0, standaloneExerciseOrder: 1);

    private static UpdateSessionExerciseRequest Exercise(int order, params int[] slots) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Exercise",
        Order = order,
        Slots = slots.Length > 0 ? [.. slots] : null
    };

    private static WodConfig Emom(int totalRounds) => new() { IntervalSeconds = 60, TotalRounds = totalRounds };

    /// <summary>
    /// A request whose session is an EMOM of <paramref name="sessionRounds"/> rounds and whose one
    /// workout has no format of its own.
    /// </summary>
    private static UpdateTrainingPlanRequest InheritingRequest(
        int sessionRounds, params UpdateSessionExerciseRequest[] exercises)
    {
        var request = ValidRequest();
        var session = request.Weeks[0].Sessions[0];
        session.Format = WorkoutFormat.EMOM;
        session.FormatConfig = Emom(sessionRounds);
        session.Workouts[0].Exercises = [.. exercises];
        session.StandaloneExercises = [];
        return request;
    }

    private void ShouldFailWith(UpdateTrainingPlanRequest request, string errorCode)
    {
        _validator.TestValidate(request).Errors.Should().ContainSingle()
            .Which.ErrorCode.Should().Be(errorCode);
    }

    [Fact]
    public void Validate_SlotsOnWorkoutInheritingSessionEmom_Passes()
    {
        var request = InheritingRequest(10, Exercise(1, 1, 5), Exercise(2, 2));

        _validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_WorkoutWithoutFormatButOwnConfig_IsCheckedAgainstSessionConfig()
    {
        var request = InheritingRequest(10, Exercise(1, 5));
        request.Weeks[0].Sessions[0].Workouts[0].FormatConfig = new WodConfig { TotalRounds = 3 };

        _validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_SlotAboveInheritedTotalRounds_Fails()
    {
        var request = InheritingRequest(4, Exercise(1, 5));

        ShouldFailWith(request, ErrorCodes.WorkoutSlotsInvalid);
        _validator.TestValidate(request).Errors[0].PropertyName.ToUpperInvariant().Should().Contain("WORKOUTS[0]");
    }

    [Fact]
    public void Validate_TwoExercisesInOneSlot_Fails()
    {
        ShouldFailWith(InheritingRequest(4, Exercise(1, 2), Exercise(2, 2)), ErrorCodes.WorkoutSlotConflict);
    }

    [Theory]
    [InlineData("slots")]
    [InlineData("goal")]
    public void Validate_FieldNotAllowedByStandardWorkout_Fails(string field)
    {
        var request = ValidRequest();
        var exercise = request.Weeks[0].Sessions[0].Workouts[0].Exercises[0];
        exercise.Slots = field == "slots" ? [1] : null;
        exercise.Goal = field == "goal" ? "Max reps" : null;

        ShouldFailWith(request, ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    [Fact]
    public void Validate_SupersetOnInheritedEmom_Fails()
    {
        var first = Exercise(1);
        first.SupersetGroup = 1;
        var second = Exercise(2);
        second.SupersetGroup = 1;

        ShouldFailWith(InheritingRequest(4, first, second), ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    [Theory]
    [InlineData(1, null, null)]
    [InlineData(1, null, 1)]
    public void Validate_BrokenSuperset_Fails(int? first, int? second, int? third)
    {
        var request = ValidRequest();
        var exercises = new[] { Exercise(1), Exercise(2), Exercise(3) };
        exercises[0].SupersetGroup = first;
        exercises[1].SupersetGroup = second;
        exercises[2].SupersetGroup = third;
        request.Weeks[0].Sessions[0].Workouts[0].Exercises = [.. exercises];
        request.Weeks[0].Sessions[0].StandaloneExercises = [];

        ShouldFailWith(request, ErrorCodes.WorkoutSupersetInvalid);
    }

    [Fact]
    public void Validate_CircuitWithTwoSets_ReportsTheRuleOnce()
    {
        var request = ValidRequest();
        var workout = request.Weeks[0].Sessions[0].Workouts[0];
        workout.Format = WorkoutFormat.Standard;
        workout.FormatConfig = new WodConfig { TotalRounds = 3 };
        workout.Exercises[0].Sets = [new UpdateExerciseSetRequest { SetNumber = 1 }, new UpdateExerciseSetRequest { SetNumber = 2 }];

        ShouldFailWith(request, ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    [Theory]
    [InlineData("slots")]
    [InlineData("superset")]
    [InlineData("goal")]
    public void Validate_StandaloneExerciseWithWorkoutOnlyField_Fails(string field)
    {
        var request = ValidRequest();
        var exercise = request.Weeks[0].Sessions[0].StandaloneExercises[0];
        exercise.Slots = field == "slots" ? [1] : null;
        exercise.SupersetGroup = field == "superset" ? 1 : null;
        exercise.Goal = field == "goal" ? "Max reps" : null;

        ShouldFailWith(request, ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    private static UpdateTrainingPlanRequest RequestWithRepRange(bool standalone, int? reps, int repsMax)
    {
        var request = ValidRequest();
        var session = request.Weeks[0].Sessions[0];
        var exercise = standalone ? session.StandaloneExercises[0] : session.Workouts[0].Exercises[0];
        exercise.Sets = [new UpdateExerciseSetRequest { SetNumber = 1, Reps = reps, RepsMax = repsMax }];
        return request;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Validate_RepRange_IsAccepted(bool standalone)
    {
        _validator.TestValidate(RequestWithRepRange(standalone, 8, 10)).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(false, null)]
    [InlineData(false, 10)]
    [InlineData(true, null)]
    [InlineData(true, 10)]
    public void Validate_InvalidRepRange_FailsWithOutOfRange(bool standalone, int? reps)
    {
        ShouldFailWith(RequestWithRepRange(standalone, reps, 10), ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_WeekNoteOver500Characters_FailsWithOutOfRange()
    {
        var request = ValidRequest();
        request.Weeks[0].Note = new string('n', 501);

        ShouldFailWith(request, ErrorCodes.OutOfRange);
    }

    [Theory]
    [InlineData(500, true)]
    [InlineData(501, false)]
    public void Validate_DayNoteLength_IsCheckedAfterTrimming(int length, bool isValid)
    {
        var request = ValidRequest();
        request.Weeks[0].DayNotes = new Dictionary<int, string> { [1] = $"  {new string('a', length)}  " };

        var result = _validator.TestValidate(request);

        result.Errors.Any(e => e.ErrorCode == ErrorCodes.OutOfRange).Should().Be(!isValid);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    [InlineData(3, 3)]
    public void Validate_InvalidTrainingDays_FailsWithOutOfRange(params int[] days)
    {
        var request = ValidRequest();
        request.TrainingDays = [.. days];

        ShouldFailWith(request, ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_UndefinedDifficulty_FailsWithOutOfRange()
    {
        var request = ValidRequest();
        request.Difficulty = (ExerciseDifficulty)99;

        ShouldFailWith(request, ErrorCodes.OutOfRange);
    }
}
