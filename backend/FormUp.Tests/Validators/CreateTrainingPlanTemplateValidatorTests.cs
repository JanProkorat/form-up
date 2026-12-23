using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlanTemplates.CreateTemplate;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FormUp.Application.Features.TrainingPlanTemplates.UpdateTemplate;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Unit tests for <see cref="CreateTrainingPlanTemplateValidator"/> (training plan templates, #862 review
/// MAJOR): a caller-supplied week tree must reject an invalid inner <c>WodConfig</c> at
/// template-create time, with the same rigor <c>UpdateTrainingPlanValidator</c> applies on the
/// plan write path — otherwise <c>instantiate</c> clones the bad config verbatim into a real
/// <see cref="Domain.Documents.TrainingPlan"/> that its own PUT would reject with 400.
/// </summary>
/// <remarks>
/// Asserts on <c>ErrorCode</c>, never on <c>PropertyName</c> — this repo's global camelCasing
/// <c>PropertyNameResolver</c> only takes effect once the full app host has booted, so a bare
/// validator-only test run sees the raw FluentValidation default instead, and a
/// <c>PropertyName</c> assertion that happens to pass in isolation can flake under the full suite.
/// </remarks>
public class CreateTrainingPlanTemplateValidatorTests
{
    private readonly CreateTrainingPlanTemplateValidator _validator = new();

    /// <summary>
    /// Builds an otherwise-valid week with a single session carrying one workout with one
    /// exercise, so <c>Format</c>/<c>FormatConfig</c> at each of the three levels can be varied
    /// independently by the caller.
    /// </summary>
    private static TrainingPlanTemplateWeekRequest BuildValidWeek() => new()
    {
        WeekNumber = 1,
        Days =
        [
            new TrainingPlanTemplateDayRequest
            {
                DayOfWeek = 1,
                Sessions =
                [
                    new TemplateSessionRequest
                    {
                        Name = "Push Day",
                        Order = 1,
                        Workouts =
                        [
                            new TemplateWorkoutRequest
                            {
                                Order = 0,
                                Name = "Main",
                                Exercises =
                                [
                                    new TemplateSessionExerciseRequest
                                    {
                                        ExerciseExternalId = Guid.NewGuid(),
                                        ExerciseName = "Bench Press",
                                        Order = 1
                                    }
                                ]
                            }
                        ]
                    }
                ]
            }
        ]
    };

    private static CreateTrainingPlanTemplateRequest BuildRequest(TrainingPlanTemplateWeekRequest week) => new()
    {
        Name = "Test Template",
        Weeks = [week]
    };

    /// <summary>
    /// Builds a week carrying exactly <paramref name="sessionCount"/> minimal-but-valid sessions
    /// (each satisfying the "at least one workout or standalone exercise" rule), spread across as
    /// many days as needed (max 7 sessions per day, max 7 days) so the week-level aggregate cap is
    /// exercised independently of any single day's count.
    /// </summary>
    private static TrainingPlanTemplateWeekRequest BuildWeekWithSessionCount(int sessionCount)
    {
        List<TrainingPlanTemplateDayRequest> days = [];
        var remaining = sessionCount;
        var dayOfWeek = 1;

        while (remaining > 0)
        {
            var sessionsOnDay = Math.Min(remaining, 7);
            days.Add(new TrainingPlanTemplateDayRequest
            {
                DayOfWeek = dayOfWeek,
                Sessions = Enumerable.Range(1, sessionsOnDay).Select(order => new TemplateSessionRequest
                {
                    Name = $"Session {dayOfWeek}-{order}",
                    Order = order,
                    StandaloneExercises =
                    [
                        new TemplateSessionExerciseRequest
                        {
                            ExerciseExternalId = Guid.NewGuid(),
                            ExerciseName = "Filler",
                            Order = 1
                        }
                    ]
                }).ToList()
            });
            remaining -= sessionsOnDay;
            dayOfWeek++;
        }

        return new TrainingPlanTemplateWeekRequest { WeekNumber = 1, Days = days };
    }

    private static TemplateSessionExerciseRequest BuildExercise(int order) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = $"Exercise {order}",
        Order = order
    };

    [Theory]
    [InlineData("repsMaxWithoutReps", ErrorCodes.OutOfRange)]
    [InlineData("repsMaxNotAboveReps", ErrorCodes.OutOfRange)]
    [InlineData("standaloneRepsMaxOverLimit", ErrorCodes.OutOfRange)]
    [InlineData("slotsInStandardWorkout", ErrorCodes.WorkoutFormatFieldNotAllowed)]
    [InlineData("goalInEmomWorkout", ErrorCodes.WorkoutFormatFieldNotAllowed)]
    [InlineData("standaloneSlots", ErrorCodes.WorkoutFormatFieldNotAllowed)]
    [InlineData("standaloneSupersetGroup", ErrorCodes.WorkoutFormatFieldNotAllowed)]
    [InlineData("standaloneGoal", ErrorCodes.WorkoutFormatFieldNotAllowed)]
    [InlineData("sharedSlot", ErrorCodes.WorkoutSlotConflict)]
    [InlineData("supersetOfOne", ErrorCodes.WorkoutSupersetInvalid)]
    [InlineData("supersetNotAdjacent", ErrorCodes.WorkoutSupersetInvalid)]
    [InlineData("slotsInheritingSessionEmom", null)]
    [InlineData("slotsAndGoalInheritingSessionTabata", null)]
    public void Validate_ExerciseStructure_FollowsTheWorkoutsEffectiveFormat(string scenario, string? expectedCode)
    {
        var week = BuildValidWeek();
        var session = week.Days[0].Sessions[0];
        var exercises = session.Workouts[0].Exercises;
        var first = exercises[0];
        var standalone = BuildExercise(2);
        session.StandaloneExercises = [standalone];

        switch (scenario)
        {
            case "repsMaxWithoutReps":
                first.Sets = [new TemplateExerciseSetRequest { SetNumber = 1, RepsMax = 10 }];
                break;
            case "repsMaxNotAboveReps":
                first.Sets = [new TemplateExerciseSetRequest { SetNumber = 1, Reps = 8, RepsMax = 8 }];
                break;
            case "standaloneRepsMaxOverLimit":
                standalone.Sets = [new TemplateExerciseSetRequest { SetNumber = 1, Reps = 8, RepsMax = 1001 }];
                break;
            case "slotsInStandardWorkout":
                first.Slots = [1];
                break;
            case "goalInEmomWorkout":
                session.Workouts[0].Format = WorkoutFormat.EMOM;
                session.Workouts[0].FormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 4 };
                first.Goal = "Max reps";
                break;
            case "standaloneSlots":
                standalone.Slots = [1];
                break;
            case "standaloneSupersetGroup":
                standalone.SupersetGroup = 1;
                break;
            case "standaloneGoal":
                standalone.Goal = "Max reps";
                break;
            case "sharedSlot":
                session.Format = WorkoutFormat.EMOM;
                session.FormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 4 };
                exercises.Add(BuildExercise(2));
                first.Slots = [1];
                exercises[1].Slots = [1];
                standalone.Order = 3;
                break;
            case "supersetOfOne":
                first.SupersetGroup = 1;
                break;
            case "supersetNotAdjacent":
                exercises.AddRange([BuildExercise(2), BuildExercise(3)]);
                first.SupersetGroup = 1;
                exercises[2].SupersetGroup = 1;
                standalone.Order = 4;
                break;
            case "slotsInheritingSessionEmom":
                session.Format = WorkoutFormat.EMOM;
                session.FormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 4 };
                first.Slots = [1, 3];
                break;
            case "slotsAndGoalInheritingSessionTabata":
                session.Format = WorkoutFormat.Tabata;
                session.FormatConfig = new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 4 };
                first.Slots = [1, 3];
                first.Goal = "Max reps";
                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(scenario), scenario, null);
        }

        var createResult = _validator.TestValidate(BuildRequest(week));
        var updateResult = new UpdateTrainingPlanTemplateValidator().TestValidate(
            new UpdateTrainingPlanTemplateRequest
            {
                TemplateId = Guid.NewGuid(),
                Name = "Template",
                Version = 1,
                Weeks = [week]
            });

        string[] expected = expectedCode is null ? [] : [expectedCode];
        createResult.Errors.Select(error => error.ErrorCode).Distinct().Should().Equal(expected);
        updateResult.Errors.Select(error => error.ErrorCode).Distinct().Should().Equal(expected);
    }

    [Fact]
    public void Validate_TemplateOnlyGoal_Passes()
    {
        var result = _validator.TestValidate(new CreateTrainingPlanTemplateRequest
        {
            Name = "Strength block",
            Goal = TrainingTemplateGoal.Strength
        });

        result.ShouldNotHaveValidationErrorFor(x => x.Goal);
    }

    [Fact]
    public void Validate_UndefinedGoal_Fails()
    {
        var result = _validator.TestValidate(new CreateTrainingPlanTemplateRequest
        {
            Name = "Bad goal",
            Goal = (TrainingTemplateGoal)99
        });

        result.ShouldHaveValidationErrorFor(x => x.Goal).WithErrorCode(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_SessionEmomWithValidWodConfig_Passes()
    {
        var week = BuildValidWeek();
        var session = week.Days[0].Sessions[0];
        session.Format = WorkoutFormat.EMOM;
        session.FormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 10 };

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_SessionEmomWithEmptyWodConfig_FailsWithOutOfRangeCode()
    {
        var week = BuildValidWeek();
        var session = week.Days[0].Sessions[0];
        session.Format = WorkoutFormat.EMOM;
        session.FormatConfig = new WodConfig(); // IntervalSeconds/TotalRounds missing

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_WorkoutTabataWithEmptyWodConfig_FailsWithOutOfRangeCode()
    {
        var week = BuildValidWeek();
        var workout = week.Days[0].Sessions[0].Workouts[0];
        workout.Format = WorkoutFormat.Tabata;
        workout.FormatConfig = new WodConfig(); // WorkSeconds/RestSeconds/TotalRounds missing

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_ExerciseAmrapWithEmptyWodConfig_FailsWithOutOfRangeCode()
    {
        var week = BuildValidWeek();
        var exercise = week.Days[0].Sessions[0].Workouts[0].Exercises[0];
        exercise.Format = WorkoutFormat.AMRAP;
        exercise.FormatConfig = new WodConfig(); // TimeCapSeconds missing

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_FifteenSessionsAcrossWeek_FailsWithOutOfRangeCode()
    {
        // 7 + 7 + 1, across 3 days — no single day exceeds the old per-day cap of 14, only the
        // week-level aggregate (#862 review MAJOR) catches this.
        var week = BuildWeekWithSessionCount(15);

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_FourteenSessionsAcrossWeek_Passes()
    {
        var week = BuildWeekWithSessionCount(14);

        var result = _validator.TestValidate(BuildRequest(week));

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WeekCountAndWeeksBothSupplied_FailsWithMutuallyExclusiveFieldsCode()
    {
        var request = BuildRequest(BuildValidWeek());
        request.WeekCount = 4;

        var result = _validator.TestValidate(request);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(error => error.ErrorCode == ErrorCodes.MutuallyExclusiveFields);
    }
}
