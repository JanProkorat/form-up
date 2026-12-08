using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.SessionTemplates.Shared;
using FluentAssertions;

namespace FormUp.Tests.Services.SessionTemplates;

/// <summary>
/// One test per branch of the session time estimate and of the content hash used for the
/// "changed for this session" flag.
/// </summary>
public class SessionDurationEstimatorTests
{
    private static SessionExercise Exercise(int sets, int? setDuration = null, int? setRest = null, int? exerciseRest = null) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Row",
        Order = 1,
        RestSeconds = exerciseRest,
        Sets = Enumerable.Range(1, sets)
            .Select(n => new ExerciseSet { SetNumber = n, DurationSeconds = setDuration, RestSeconds = setRest })
            .ToList()
    };

    private static TrainingWorkout Block(WorkoutFormat? format, WodConfig? config, params SessionExercise[] exercises) => new()
    {
        WorkoutId = Guid.NewGuid(),
        Format = format,
        FormatConfig = config,
        Exercises = [.. exercises]
    };

    private static int Minutes(params TrainingWorkout[] blocks) =>
        SessionDurationEstimator.EstimateMinutes(WorkoutFormat.Standard, null, blocks, []);

    [Fact]
    public void EmptySession_IsZero() => Minutes().Should().Be(0);

    [Theory]
    [InlineData(WorkoutFormat.AMRAP)]
    [InlineData(WorkoutFormat.ForTime)]
    public void TimeCapFormats_UseTheTimeCap(WorkoutFormat format) =>
        Minutes(Block(format, new WodConfig { TimeCapSeconds = 720 }, Exercise(5))).Should().Be(12);

    [Fact]
    public void Emom_IsIntervalTimesRounds() =>
        Minutes(Block(WorkoutFormat.EMOM, new WodConfig { IntervalSeconds = 60, TotalRounds = 10 }, Exercise(1))).Should().Be(10);

    [Fact]
    public void Tabata_IsWorkPlusRestTimesRounds() =>
        Minutes(Block(WorkoutFormat.Tabata, new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8 }, Exercise(1))).Should().Be(4);

    [Fact]
    public void SetsAndReps_DefaultToFortyFiveSecondsPlusSixtySecondsRest() =>
        // 3 sets x (45 + 60) = 315 s -> 6 min rounded up.
        Minutes(Block(null, null, Exercise(3))).Should().Be(6);

    [Fact]
    public void SetsAndReps_PreferSetValuesThenExerciseRest()
    {
        // Set 1 uses its own duration and rest; set 2 falls back to the exercise rest: (30 + 20) + (30 + 90) = 170 s.
        var exercise = Exercise(0, exerciseRest: 90);
        exercise.Sets =
        [
            new ExerciseSet { SetNumber = 1, DurationSeconds = 30, RestSeconds = 20 },
            new ExerciseSet { SetNumber = 2, DurationSeconds = 30 }
        ];

        Minutes(Block(null, null, exercise)).Should().Be(3);
    }

    [Fact]
    public void TimedFormatWithoutConfig_FallsBackToSetsAndReps() =>
        Minutes(Block(WorkoutFormat.AMRAP, null, Exercise(1))).Should().Be(2);

    [Fact]
    public void BlockWithoutFormat_InheritsSessionFormatAndConfig()
    {
        var minutes = SessionDurationEstimator.EstimateMinutes(
            WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600 }, [Block(null, null, Exercise(5))], []);

        minutes.Should().Be(10);
    }

    [Fact]
    public void StandaloneExercise_AddsItsOwnSetsAndBlocksAreSummed()
    {
        // Block: 600 s cap. Standalone: 1 set x (45 + 60) = 105 s. Total 705 s -> 12 min.
        var minutes = SessionDurationEstimator.EstimateMinutes(
            WorkoutFormat.Standard,
            null,
            [Block(WorkoutFormat.AMRAP, new WodConfig { TimeCapSeconds = 600 }, Exercise(1))],
            [Exercise(1)]);

        minutes.Should().Be(12);
    }

    [Fact]
    public void ContentHash_IgnoresSessionIncapableFieldsButSeesRealChanges()
    {
        var exercise = Exercise(2, 30, 30);
        var original = Block(null, null, exercise);
        var baseline = SessionWorkoutContentHash.ForBlock(original);

        exercise.Goal = "ignored";
        exercise.SupersetGroup = 1;
        exercise.Sets[0].RepsMax = 12;
        original.Order = 7;
        SessionWorkoutContentHash.ForBlock(original).Should().Be(baseline);

        exercise.Sets[0].Reps = 8;
        SessionWorkoutContentHash.ForBlock(original).Should().NotBe(baseline);
    }

    [Fact]
    public void ContentHash_OfBlockEqualsHashOfSameLibraryWorkout()
    {
        var exercise = Exercise(2, 30, 30);
        var source = new WorkoutTemplate { DefaultFormat = null, DefaultExercises = [exercise] };

        SessionWorkoutContentHash.ForSource(source).Should().Be(SessionWorkoutContentHash.ForBlock(Block(null, null, exercise)));
    }
}
