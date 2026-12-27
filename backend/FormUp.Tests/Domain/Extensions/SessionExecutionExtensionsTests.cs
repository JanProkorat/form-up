using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FluentAssertions;

namespace FormUp.Tests.Domain.Extensions;

/// <summary>
/// Unit tests for the canonical placement-exact completion rule (#938) on
/// <see cref="SessionExecutionExtensions"/>. Covers the three resolution branches directly against
/// the extension methods, without booting a full endpoint host — the integration-level agreement
/// between <c>GetTodaySession</c> and <c>GetFullTrainingPlan</c> is covered separately in
/// <c>GetTodaySessionProjectionIntegrationTests</c>.
/// </summary>
public class SessionExecutionExtensionsTests
{
    private static TrainingSession BuildDualPlacementSession(
        Guid catalogExerciseId, Guid standaloneInstanceId, Guid nestedInstanceId, Guid workoutId)
    {
        return new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Name = "Dual Placement Session",
            Order = 1,
            Workouts =
            [
                new TrainingWorkout
                {
                    WorkoutId = workoutId,
                    Order = 0,
                    Name = "Hlavní",
                    Exercises =
                    [
                        new SessionExercise
                        {
                            ExerciseId = nestedInstanceId,
                            ExerciseExternalId = catalogExerciseId,
                            ExerciseName = "Wall Ball",
                            Order = 1,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 20 }]
                        }
                    ]
                }
            ],
            StandaloneExercises =
            [
                new SessionExercise
                {
                    ExerciseId = standaloneInstanceId,
                    ExerciseExternalId = catalogExerciseId,
                    ExerciseName = "Wall Ball",
                    Order = 1,
                    Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 15 }]
                }
            ]
        };
    }

    private static SessionExecution BuildFullyLoggedExecution(Guid catalogExerciseId, Guid loggedWorkoutId)
    {
        return new SessionExecution
        {
            ExternalId = Guid.NewGuid(),
            ClientId = Guid.NewGuid(),
            SessionId = Guid.NewGuid(),
            Date = DateTime.UtcNow.Date,
            Status = SessionExecutionStatus.Partial,
            CompletedExerciseInstanceIds = [],
            DateCreated = DateTime.UtcNow,
            Version = 1,
            Performance = new SessionExecutionPerformance
            {
                StartedAt = DateTime.UtcNow.AddMinutes(-10),
                Workouts =
                [
                    new LoggedWorkout
                    {
                        WorkoutId = loggedWorkoutId,
                        Order = 0,
                        Name = "Hlavní",
                        Exercises =
                        [
                            new WorkoutExercise
                            {
                                ExerciseExternalId = catalogExerciseId,
                                ExerciseName = "Wall Ball",
                                Sets = [new WorkoutSet { SetNumber = 1, Reps = 20, CompletedAt = DateTime.UtcNow }]
                            }
                        ]
                    }
                ]
            }
        };
    }

    [Fact]
    public void ResolveCompletedInstanceIds_PlacementExact_AttributesOnlyTheLoggedWorkoutsInstance()
    {
        var catalogExerciseId = Guid.NewGuid();
        var standaloneInstanceId = Guid.NewGuid();
        var nestedInstanceId = Guid.NewGuid();
        var workoutId = Guid.NewGuid();

        var session = BuildDualPlacementSession(catalogExerciseId, standaloneInstanceId, nestedInstanceId, workoutId);
        var execution = BuildFullyLoggedExecution(catalogExerciseId, loggedWorkoutId: workoutId);

        var result = execution.ResolveCompletedInstanceIds(session);

        result.Should().BeEquivalentTo([nestedInstanceId],
            "the logged workoutId matches the real nested workout, so attribution is placement-exact");
    }

    [Fact]
    public void ResolveCompletedInstanceIds_Unattributable_FansOutToEverySiblingSharingTheCatalogId()
    {
        // Deliberately NOT the standalone+nested dual-placement fixture: a logged workoutId that
        // matches no real nested workout resolves workoutKey=null, and a STANDALONE placement
        // lives exactly at (null, catalogId) — that is a placement-exact match to the standalone,
        // not "unattributable" (see ResolveLoggedWorkoutKey_NoMatchingWorkout_ReturnsNull and the
        // GetTodaySessionProjectionIntegrationTests "StandaloneCompletedViaLiveLog" test, both of
        // which pin that case). Genuine unattributability needs the catalog exercise nested under
        // TWO DIFFERENT real workouts, with the logged workoutId matching NEITHER.
        var catalogExerciseId = Guid.NewGuid();
        var firstWorkoutInstanceId = Guid.NewGuid();
        var secondWorkoutInstanceId = Guid.NewGuid();
        var firstWorkoutId = Guid.NewGuid();
        var secondWorkoutId = Guid.NewGuid();

        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Name = "Unattributable Placement Session",
            Order = 1,
            Workouts =
            [
                new TrainingWorkout
                {
                    WorkoutId = firstWorkoutId,
                    Order = 0,
                    Name = "Workout A",
                    Exercises =
                    [
                        new SessionExercise
                        {
                            ExerciseId = firstWorkoutInstanceId,
                            ExerciseExternalId = catalogExerciseId,
                            ExerciseName = "Wall Ball",
                            Order = 1,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 20 }]
                        }
                    ]
                },
                new TrainingWorkout
                {
                    WorkoutId = secondWorkoutId,
                    Order = 1,
                    Name = "Workout B",
                    Exercises =
                    [
                        new SessionExercise
                        {
                            ExerciseId = secondWorkoutInstanceId,
                            ExerciseExternalId = catalogExerciseId,
                            ExerciseName = "Wall Ball",
                            Order = 1,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 20 }]
                        }
                    ]
                }
            ]
        };

        // Logged workoutId matches NEITHER real nested workout in the session.
        var execution = BuildFullyLoggedExecution(catalogExerciseId, loggedWorkoutId: Guid.NewGuid());

        var result = execution.ResolveCompletedInstanceIds(session);

        result.Should().BeEquivalentTo([firstWorkoutInstanceId, secondWorkoutInstanceId],
            "attribution is genuinely impossible, so both siblings sharing the catalog id are reported complete");
    }

    [Fact]
    public void ResolveCompletedInstanceIds_RepeatedExerciseLoggedOnce_CompletesOnlyTheFirstBlock()
    {
        var catalogExerciseId = Guid.NewGuid();
        var firstInstanceId = Guid.NewGuid();
        var secondInstanceId = Guid.NewGuid();
        var workoutId = Guid.NewGuid();

        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Name = "Repeated Exercise Session",
            Order = 1,
            Workouts =
            [
                new TrainingWorkout
                {
                    WorkoutId = workoutId,
                    Order = 0,
                    Name = "Hlavní",
                    Exercises =
                    [
                        new SessionExercise
                        {
                            ExerciseId = firstInstanceId,
                            ExerciseExternalId = catalogExerciseId,
                            ExerciseName = "Wall Ball",
                            Order = 1,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 20 }]
                        },
                        new SessionExercise
                        {
                            ExerciseId = secondInstanceId,
                            ExerciseExternalId = catalogExerciseId,
                            ExerciseName = "Wall Ball",
                            Order = 2,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 20 }]
                        }
                    ]
                }
            ]
        };
        var execution = BuildFullyLoggedExecution(catalogExerciseId, loggedWorkoutId: workoutId);

        var result = execution.ResolveCompletedInstanceIds(session);

        result.Should().BeEquivalentTo([firstInstanceId],
            "the first logged block belongs to the first planned block");
    }

    [Fact]
    public void ResolveCompletedInstanceIds_RepeatedExerciseBothLogged_CompletesOnlyTheFinishedBlock()
    {
        var catalogExerciseId = Guid.NewGuid();
        var unfinishedInstanceId = Guid.NewGuid();
        var finishedInstanceId = Guid.NewGuid();
        var workoutId = Guid.NewGuid();
        var session = BuildDualPlacementSession(catalogExerciseId, finishedInstanceId, unfinishedInstanceId, workoutId);
        var secondBlock = session.StandaloneExercises.Single();
        secondBlock.Order = 2;
        session.StandaloneExercises.Clear();
        session.Workouts[0].Exercises.Add(secondBlock);
        var execution = BuildFullyLoggedExecution(catalogExerciseId, loggedWorkoutId: workoutId);
        execution.Performance!.Workouts[0].Exercises.Insert(0, new WorkoutExercise
        {
            ExerciseExternalId = catalogExerciseId,
            ExerciseName = "Wall Ball",
            Sets = [new WorkoutSet { SetNumber = 1, Reps = 20 }]
        });

        var result = execution.ResolveCompletedInstanceIds(session);

        result.Should().BeEquivalentTo([finishedInstanceId]);
    }

    [Fact]
    public void ResolveCompletedInstanceIds_NoPerformance_ReturnsRawCheckboxIdsVerbatim()
    {
        var catalogExerciseId = Guid.NewGuid();
        var standaloneInstanceId = Guid.NewGuid();
        var nestedInstanceId = Guid.NewGuid();
        var workoutId = Guid.NewGuid();

        var session = BuildDualPlacementSession(catalogExerciseId, standaloneInstanceId, nestedInstanceId, workoutId);
        var execution = new SessionExecution
        {
            ExternalId = Guid.NewGuid(),
            ClientId = Guid.NewGuid(),
            SessionId = session.SessionId,
            Date = DateTime.UtcNow.Date,
            Status = SessionExecutionStatus.Partial,
            CompletedExerciseInstanceIds = [standaloneInstanceId],
            DateCreated = DateTime.UtcNow,
            Version = 1
        };

        var result = execution.ResolveCompletedInstanceIds(session);

        result.Should().BeEquivalentTo([standaloneInstanceId]);
    }

    [Fact]
    public void ResolveLoggedWorkoutKey_MatchingRealWorkout_ReturnsTheSameId()
    {
        var workoutId = Guid.NewGuid();
        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Workouts = [new TrainingWorkout { WorkoutId = workoutId, Order = 0, Name = "Hlavní" }]
        };

        session.ResolveLoggedWorkoutKey(workoutId).Should().Be(workoutId);
    }

    [Fact]
    public void ResolveLoggedWorkoutKey_NoMatchingWorkout_ReturnsNull()
    {
        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Order = 0, Name = "Hlavní" }]
        };

        session.ResolveLoggedWorkoutKey(Guid.NewGuid()).Should().BeNull();
    }

    private static (TrainingSession Session, Guid WorkoutId, Guid InstanceId, Guid CatalogId) BuildCircuit(
        WorkoutFormat? format, int? totalRounds)
    {
        var workoutId = Guid.NewGuid();
        var instanceId = Guid.NewGuid();
        var catalogId = Guid.NewGuid();

        var session = new TrainingSession
        {
            SessionId = Guid.NewGuid(),
            Name = "Circuit",
            Order = 1,
            Workouts =
            [
                new TrainingWorkout
                {
                    WorkoutId = workoutId,
                    Order = 0,
                    Name = "Circuit",
                    Format = format,
                    FormatConfig = new WodConfig { TotalRounds = totalRounds, Scoring = WorkoutScoring.Sets },
                    Exercises =
                    [
                        new SessionExercise
                        {
                            ExerciseId = instanceId,
                            ExerciseExternalId = catalogId,
                            ExerciseName = "Burpee",
                            Order = 1,
                            Sets = [new ExerciseSet { SetNumber = 1, Type = SetType.Normal, Reps = 10 }]
                        }
                    ]
                }
            ]
        };

        return (session, workoutId, instanceId, catalogId);
    }

    private static SessionExecution LogRounds(Guid workoutId, Guid catalogId, int completedSets)
    {
        var sets = Enumerable.Range(1, completedSets)
            .Select(n => new WorkoutSet { SetNumber = n, Reps = 10, CompletedAt = DateTime.UtcNow })
            .ToList();

        return new SessionExecution
        {
            ExternalId = Guid.NewGuid(),
            ClientId = Guid.NewGuid(),
            SessionId = Guid.NewGuid(),
            Date = DateTime.UtcNow.Date,
            Status = SessionExecutionStatus.Partial,
            CompletedExerciseInstanceIds = [],
            DateCreated = DateTime.UtcNow,
            Version = 1,
            Performance = new SessionExecutionPerformance
            {
                StartedAt = DateTime.UtcNow.AddMinutes(-10),
                Workouts =
                [
                    new LoggedWorkout
                    {
                        WorkoutId = workoutId,
                        Order = 0,
                        Name = "Circuit",
                        Exercises =
                        [
                            new WorkoutExercise
                            {
                                ExerciseExternalId = catalogId,
                                ExerciseName = "Burpee",
                                Sets = sets
                            }
                        ]
                    }
                ]
            }
        };
    }

    [Theory]
    [InlineData(1, false)]
    [InlineData(2, false)]
    [InlineData(3, true)]
    public void ResolveCompletedInstanceIds_StandardCircuitThreeRounds_CompleteOnlyWhenAllRoundsLogged(
        int loggedRounds, bool expectedComplete)
    {
        var (session, workoutId, instanceId, catalogId) = BuildCircuit(WorkoutFormat.Standard, totalRounds: 3);
        var execution = LogRounds(workoutId, catalogId, loggedRounds);

        execution.ResolveCompletedInstanceIds(session).Contains(instanceId).Should().Be(expectedComplete);
    }

    [Fact]
    public void SelectSessionRecord_PrefersACompleteRecordThenTheLatestDayWithWork()
    {
        var instanceId = Guid.NewGuid();
        var session = new TrainingSession
        {
            StandaloneExercises =
            [
                new SessionExercise { ExerciseId = instanceId },
                new SessionExercise { ExerciseId = Guid.NewGuid() }
            ]
        };
        var today = DateTime.UtcNow.Date;
        var complete = new SessionExecution { Date = today.AddDays(-9), Status = SessionExecutionStatus.Completed };
        var worked = new SessionExecution { Date = today.AddDays(-5), CompletedExerciseInstanceIds = [instanceId] };
        var untouched = new SessionExecution { Date = today, Performance = new SessionExecutionPerformance() };

        new[] { untouched, worked, complete }.SelectSessionRecord(session).Should().BeSameAs(complete);
        new[] { untouched, worked }.SelectSessionRecord(session).Should().BeSameAs(worked);
        new[] { untouched }.SelectSessionRecord(session).Should().BeNull();
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData(WorkoutFormat.Standard, null)]
    [InlineData(WorkoutFormat.Standard, 1)]
    [InlineData(WorkoutFormat.EMOM, 8)]
    [InlineData(WorkoutFormat.Tabata, 8)]
    public void ResolveCompletedInstanceIds_NonCircuitWorkout_CompleteAfterOneLoggedSet(
        WorkoutFormat? format, int? totalRounds)
    {
        var (session, workoutId, instanceId, catalogId) = BuildCircuit(format, totalRounds);
        var execution = LogRounds(workoutId, catalogId, completedSets: 1);

        execution.ResolveCompletedInstanceIds(session).Should().Contain(instanceId);
    }
}
