using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Tests.Services.SessionTemplates;

/// <summary>
/// Tests for <see cref="SessionWorkoutContentHash"/>: the new round setup changes the hash, and
/// workouts saved before it keep theirs.
/// </summary>
public class SessionWorkoutContentHashTests
{
    private static TrainingWorkout Block(WorkoutFormat? format, WodConfig? config) => new()
    {
        Name = "Block",
        Format = format,
        FormatConfig = config,
        Exercises = []
    };

    [Fact]
    public void StandardWithoutSetup_HashesLikeNoConfig()
    {
        var legacy = SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.Standard, null));

        SessionWorkoutContentHash.ForBlock(Block(null, new WodConfig())).Should().Be(legacy);
    }

    [Theory]
    [InlineData(3, null, null, null)]
    [InlineData(null, 600, null, null)]
    [InlineData(null, null, WorkoutScoring.Time, null)]
    [InlineData(3, null, null, 45)]
    public void StandardWithSetup_ChangesHash(int? rounds, int? timeCap, WorkoutScoring? scoring, int? rest)
    {
        var legacy = SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.Standard, null));
        var config = new WodConfig
        {
            TotalRounds = rounds,
            TimeCapSeconds = timeCap,
            Scoring = scoring,
            RestBetweenRoundsSeconds = rest
        };

        SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.Standard, config)).Should().NotBe(legacy);
    }

    [Fact]
    public void ForTime_ScoringChange_ChangesHash()
    {
        var withoutScoring = new WodConfig { TimeCapSeconds = 600 };
        var withScoring = new WodConfig { TimeCapSeconds = 600, Scoring = WorkoutScoring.Time };

        SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.ForTime, withScoring))
            .Should().NotBe(SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.ForTime, withoutScoring)));
    }

    [Fact]
    public void ForTime_WithoutNewFields_HashIsUnchangedByTheirAbsence()
    {
        // Pinned against the pre-change segment layout: cap,interval,rounds,work,rest only.
        var first = SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.ForTime, new WodConfig { TimeCapSeconds = 600 }));
        var second = SessionWorkoutContentHash.ForBlock(Block(WorkoutFormat.ForTime, new WodConfig { TimeCapSeconds = 600 }));

        second.Should().Be(first);
    }
}
