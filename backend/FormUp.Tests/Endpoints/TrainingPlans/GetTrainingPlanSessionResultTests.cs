using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.TrainingPlans.GetTrainingPlan;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// What the plan detail tells the coach about each session the client worked on.
/// </summary>
[Collection(TestCollection.Name)]
public class GetTrainingPlanSessionResultTests(FitnessApiFactory factory)
{
    private static readonly DateTime Day = DateTime.UtcNow.Date.AddDays(-4);

    [Fact]
    public async Task Read_PartlyDoneLogWithScoredAmrap_ReportsWhatTheClientDid()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        var score = new WodResult { RoundsCompleted = 5, ExtraReps = 4 };
        await world.SeedAsync(Day, performance: new SessionExecutionPerformance
        {
            StartedAt = Day.AddHours(18),
            Mood = 4,
            Notes = "Skipped the dips",
            Workouts =
            [
                new LoggedWorkout
                {
                    WorkoutId = world.Strength.WorkoutId,
                    Exercises = [FinishSessionFixture.Logged(world.Bench, 45, Day.AddHours(18.2), Day.AddMinutes(1111))]
                },
                // An id the plan does not hold: the workout is found through its exercise.
                new LoggedWorkout
                {
                    WorkoutId = Guid.NewGuid(),
                    Exercises =
                    [
                        new WorkoutExercise
                        {
                            ExerciseExternalId = world.PushUp.ExerciseExternalId,
                            ExerciseName = world.PushUp.ExerciseName,
                            WodResult = score
                        }
                    ]
                }
            ]
        });

        var entry = await ReadEntryAsync(world);

        entry.Status.Should().Be(SessionResultStatus.PartlyDone);
        entry.CompletedDate.Should().Be(DateOnly.FromDateTime(Day));
        entry.DoneExerciseInstanceIds.Should().BeEquivalentTo([world.Bench.ExerciseId, world.PushUp.ExerciseId]);
        entry.DoneExerciseCount.Should().Be(2);
        entry.TotalExerciseCount.Should().Be(4);
        var result = entry.WorkoutResults.Should().ContainSingle().Subject;
        result.WorkoutId.Should().Be(world.Amrap.WorkoutId);
        result.WodResult.Should().BeEquivalentTo(score);
        entry.Mood.Should().Be(4);
        entry.Notes.Should().Be("Skipped the dips");
        entry.DurationMinutes.Should().Be(31);
        entry.CompletedAt.Should().Be(Day.AddMinutes(1111));
    }

    [Fact]
    public async Task Read_TicksOnlyFinishedByCoach_ReportsDoneWithoutAnInventedTime()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        // Created another day, so only the noon stand-in falls on the record's day.
        await world.SeedAsync(Day, created: Day.AddDays(-1), ticked: [world.Dips.ExerciseId]);

        var before = await ReadEntryAsync(world);
        (await world.FinishAsync()).EnsureSuccessStatusCode();
        var after = await ReadEntryAsync(world);

        before.Status.Should().Be(SessionResultStatus.PartlyDone);
        before.CompletedAt.Should().BeNull();
        after.Status.Should().Be(SessionResultStatus.Done);
        after.DoneExerciseInstanceIds.Should().Equal(world.Dips.ExerciseId);
        after.CompletedDate.Should().Be(DateOnly.FromDateTime(Day));
        after.CompletedAt.Should().BeNull();
        after.DurationMinutes.Should().BeNull();
    }

    [Fact]
    public async Task Read_ClientFinishedWithSkippedExercises_CountsOnlyLoggedOnes()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        // The client's own finish ticks every exercise, skipped ones included.
        await world.SeedAsync(
            Day,
            status: SessionExecutionStatus.Completed,
            ticked: world.Session.AllExercises.Select(e => e.ExerciseId),
            performance: new SessionExecutionPerformance
            {
                StartedAt = Day.AddHours(8),
                CompletedAt = Day.AddHours(9),
                Workouts =
                [
                    new LoggedWorkout
                    {
                        WorkoutId = world.Strength.WorkoutId,
                        Exercises = [FinishSessionFixture.Logged(world.Bench, 45, Day.AddHours(8.5))]
                    }
                ]
            });

        var entry = await ReadEntryAsync(world);

        entry.Status.Should().Be(SessionResultStatus.Done);
        entry.DoneExerciseInstanceIds.Should().Equal(world.Bench.ExerciseId);
        entry.DurationMinutes.Should().Be(60);
    }

    [Fact]
    public async Task Read_OpenedButUntouchedRecord_HasNoResult()
    {
        var world = await FinishSessionFixture.CreateAsync(factory);
        await world.SeedAsync(Day, performance: new SessionExecutionPerformance { StartedAt = Day.AddHours(8), Mood = 3 });

        var entry = await ReadEntryAsync(world);

        entry.Status.Should().BeNull();
        entry.CompletedDate.Should().BeNull();
        entry.DoneExerciseCount.Should().BeNull();
        entry.Mood.Should().BeNull();
    }

    private static async Task<SessionExecutionDto> ReadEntryAsync(FinishSessionFixture world)
    {
        var plan = await world.Trainer.Http.GetFromJsonAsync<JsonElement>(
            $"/training/plans/{world.Plan.ExternalId}", TestContext.Current.CancellationToken);

        return plan.GetProperty("sessionExecutions")
            .Deserialize<List<SessionExecutionDto>>(FinishSessionFixture.Json)!
            .Should().ContainSingle().Subject;
    }
}
