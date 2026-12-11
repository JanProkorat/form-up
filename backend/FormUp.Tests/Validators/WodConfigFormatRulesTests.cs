using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.CreateWorkoutTemplate;

namespace FormUp.Tests.Validators;

/// <summary>
/// Per-format rules for rounds, time cap, scoring and rest between rounds, checked through the
/// workout-template create validator (which shares them with every other call site).
/// </summary>
public class WodConfigFormatRulesTests
{
    private readonly CreateWorkoutTemplateValidator _validator = new();

    private static CreateWorkoutTemplateRequest Request(
        WorkoutFormat? format, WodConfig? config, int setsPerExercise = 1, int? restBetweenSets = null) => new()
    {
        Name = "Setup",
        DefaultFormat = format,
        DefaultFormatConfig = config,
        RestBetweenSetsSeconds = restBetweenSets,
        DefaultExercises =
        [
            new CreateWorkoutTemplateExerciseRequest
            {
                ExerciseExternalId = Guid.NewGuid(),
                ExerciseName = "Squat",
                Order = 1,
                Sets = Enumerable.Range(1, setsPerExercise)
                    .Select(n => new CreateWorkoutTemplateSetRequest { SetNumber = n, Reps = 5 }).ToList()
            }
        ]
    };

    private static void Rejects(TestValidationResult<CreateWorkoutTemplateRequest> result, string code) =>
        result.Errors.Should().Contain(e => e.ErrorCode == code);

    public static TheoryData<WorkoutFormat?, WodConfig> Accepted => new()
    {
        { WorkoutFormat.Standard, new WodConfig() },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 1 } },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 50, TimeCapSeconds = 900, Scoring = WorkoutScoring.Time } },
        { WorkoutFormat.Standard, new WodConfig { Scoring = WorkoutScoring.Sets } },
        { WorkoutFormat.Standard, new WodConfig { Scoring = WorkoutScoring.None } },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 3, RestBetweenRoundsSeconds = 60 } },
        { null, new WodConfig { TotalRounds = 3, Scoring = WorkoutScoring.Time } },
        { WorkoutFormat.ForTime, new WodConfig() },
        { WorkoutFormat.ForTime, new WodConfig { TimeCapSeconds = 600, TotalRounds = 5, Scoring = WorkoutScoring.RoundsAndReps } },
        { WorkoutFormat.ForTime, new WodConfig { Scoring = WorkoutScoring.Time } },
        { WorkoutFormat.ForTime, new WodConfig { TotalRounds = 3, RestBetweenRoundsSeconds = 30 } },
        { WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600, Scoring = WorkoutScoring.RoundsAndReps } },
        { WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600, Scoring = WorkoutScoring.None } },
        { WorkoutFormat.EMOM, new WodConfig { IntervalSeconds = 60, TotalRounds = 120, Scoring = WorkoutScoring.RepsPerRound } },
        { WorkoutFormat.Tabata, new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8, Scoring = WorkoutScoring.None } },
    };

    [Theory]
    [MemberData(nameof(Accepted))]
    public void Config_Accepted(WorkoutFormat? format, WodConfig config) =>
        _validator.TestValidate(Request(format, config)).IsValid.Should().BeTrue();

    public static TheoryData<WorkoutFormat?, WodConfig, string> Rejected => new()
    {
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 0 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 51 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.ForTime, new WodConfig { TotalRounds = 51 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600, TotalRounds = 2 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.AMRAP, new WodConfig(), ErrorCodes.OutOfRange },
        { WorkoutFormat.EMOM, new WodConfig { IntervalSeconds = 60, TotalRounds = 5, TimeCapSeconds = 300 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Tabata, new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8, TimeCapSeconds = 300 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Standard, new WodConfig { Scoring = WorkoutScoring.RoundsAndReps }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.ForTime, new WodConfig { Scoring = WorkoutScoring.Sets }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600, Scoring = WorkoutScoring.Time }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.EMOM, new WodConfig { IntervalSeconds = 60, TotalRounds = 5, Scoring = WorkoutScoring.Time }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Tabata, new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8, Scoring = WorkoutScoring.Sets }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Standard, new WodConfig { Scoring = (WorkoutScoring)99 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.Standard, new WodConfig { RestBetweenRoundsSeconds = 30 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 1, RestBetweenRoundsSeconds = 30 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Standard, new WodConfig { TotalRounds = 3, RestBetweenRoundsSeconds = 601 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.Standard, new WodConfig { TimeCapSeconds = 0 }, ErrorCodes.OutOfRange },
        { WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600, RestBetweenRoundsSeconds = 30 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.EMOM, new WodConfig { IntervalSeconds = 60, TotalRounds = 5, RestBetweenRoundsSeconds = 30 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
        { WorkoutFormat.Tabata, new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8, RestBetweenRoundsSeconds = 30 }, ErrorCodes.WorkoutFormatFieldNotAllowed },
    };

    [Theory]
    [MemberData(nameof(Rejected))]
    public void Config_Rejected(WorkoutFormat? format, WodConfig config, string code) =>
        Rejects(_validator.TestValidate(Request(format, config)), code);

    [Fact]
    public void Circuit_WithRestBetweenSets_IsRejected() =>
        Rejects(
            _validator.TestValidate(Request(WorkoutFormat.Standard, new WodConfig { TotalRounds = 3 }, restBetweenSets: 60)),
            ErrorCodes.WorkoutFormatFieldNotAllowed);

    [Fact]
    public void Circuit_WithMoreThanOneSetPerExercise_IsRejected() =>
        Rejects(
            _validator.TestValidate(Request(WorkoutFormat.Standard, new WodConfig { TotalRounds = 2 }, setsPerExercise: 2)),
            ErrorCodes.WorkoutFormatFieldNotAllowed);

    [Fact]
    public void SingleRound_KeepsSetsAndRestBetweenSets() =>
        _validator.TestValidate(Request(WorkoutFormat.Standard, new WodConfig { TotalRounds = 1 }, setsPerExercise: 3, restBetweenSets: 60))
            .IsValid.Should().BeTrue();

    [Fact]
    public void LegacyAmrapWithoutConfig_StillValid() =>
        _validator.TestValidate(Request(WorkoutFormat.AMRAP, null)).Errors
            .Should().NotContain(e => e.ErrorCode == ErrorCodes.WorkoutFormatFieldNotAllowed);
}
