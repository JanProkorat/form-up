using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Services;
using FormUp.Tests.Endpoints.SessionExecutions;

namespace FormUp.Tests.Services;

/// <summary>
/// Tests for <see cref="PrDetectionService"/>.
/// </summary>
public class PrDetectionServiceTests
{
    /// <summary>
    /// The earlier session did 60 kg × 10 in its first block and 100 kg × 5 in its second. The best to beat is
    /// 100 kg × 5: the weight from the later block, with the reps done at that weight.
    /// </summary>
    [Theory]
    [InlineData(80, 5, false)]
    [InlineData(100, 5, false)]
    [InlineData(100, 8, true)]
    public async Task DetectAndMarkPRsAsync_EarlierSessionRepeatsExercise_ComparesWithHeaviestBlock(
        int weight, int reps, bool expectedRecord)
    {
        var exerciseId = Guid.NewGuid();
        var earlierSession = LogWithBlocks(exerciseId, (60, 10), (100, 5));
        var currentSession = LogWithBlocks(exerciseId, (weight, reps));
        var service = new PrDetectionService(WorkoutLogTestHelpers.CreateMockMongo(logs: [earlierSession]));

        var descriptions = await service.DetectAndMarkPRsAsync(currentSession, TestContext.Current.CancellationToken);

        currentSession.Exercises[0].Sets[0].IsPR.Should().Be(expectedRecord);
        descriptions.Should().HaveCount(expectedRecord ? 1 : 0);
    }

    /// <summary>
    /// With an earlier best of 60 kg × 5, a later block counts as a record only when it beats the block before it.
    /// </summary>
    [Theory]
    [InlineData(80, 5, false)]
    [InlineData(100, 5, false)]
    [InlineData(100, 8, true)]
    [InlineData(110, 5, true)]
    public async Task DetectAndMarkPRsAsync_CurrentSessionRepeatsExercise_CarriesBestIntoNextBlock(
        int weight, int reps, bool expectedRecord)
    {
        var exerciseId = Guid.NewGuid();
        var earlierSession = LogWithBlocks(exerciseId, (60, 5));
        var currentSession = LogWithBlocks(exerciseId, (100, 5), (weight, reps));
        var service = new PrDetectionService(WorkoutLogTestHelpers.CreateMockMongo(logs: [earlierSession]));

        var descriptions = await service.DetectAndMarkPRsAsync(currentSession, TestContext.Current.CancellationToken);

        currentSession.Exercises[0].Sets[0].IsPR.Should().BeTrue();
        currentSession.Exercises[1].Sets[0].IsPR.Should().Be(expectedRecord);
        descriptions.Should().HaveCount(expectedRecord ? 2 : 1);
    }

    private static SessionExecution LogWithBlocks(Guid exerciseId, params (int Weight, int Reps)[] blocks)
    {
        var log = WorkoutLogTestHelpers.CreateLog(isCompleted: true);
        log.Performance!.Workouts =
        [
            new LoggedWorkout
            {
                WorkoutId = Guid.NewGuid(),
                Exercises = blocks.Select(block => new WorkoutExercise
                {
                    ExerciseExternalId = exerciseId,
                    ExerciseName = "Squat",
                    Sets =
                    [
                        new WorkoutSet { SetNumber = 1, Reps = block.Reps, WeightKg = block.Weight, CompletedAt = DateTime.UtcNow }
                    ]
                }).ToList()
            }
        ];
        return log;
    }
}
