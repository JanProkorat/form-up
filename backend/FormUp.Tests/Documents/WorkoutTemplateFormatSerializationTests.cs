using FluentAssertions;
using FormUp.Application.Domain.Documents;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;

namespace FormUp.Tests.Documents;

/// <summary>
/// Proves the workout format fields are additive: a stored workout without them still reads, and
/// unset values are not written. No Docker required.
/// </summary>
public class WorkoutTemplateFormatSerializationTests
{
    [Fact]
    public void OldDocumentWithoutFormatFields_DeserializesWithNulls()
    {
        var document = new WorkoutTemplate
        {
            Name = "Legacy",
            RestBetweenSetsSeconds = 60,
            DefaultExercises =
            [
                new SessionExercise
                {
                    ExerciseName = "Squat",
                    Slots = [1],
                    SupersetGroup = 1,
                    Sets = [new ExerciseSet { SetNumber = 1, Reps = 5, RepsMax = 8 }],
                },
            ],
        }.ToBsonDocument();

        document.Remove("restBetweenSetsSeconds");
        var exercise = document["defaultExercises"].AsBsonArray[0].AsBsonDocument;
        exercise.Remove("slots");
        exercise.Remove("supersetGroup");
        exercise["sets"].AsBsonArray[0].AsBsonDocument.Remove("repsMax");

        var read = BsonSerializer.Deserialize<WorkoutTemplate>(document);

        read.RestBetweenSetsSeconds.Should().BeNull();
        read.RestBetweenExercisesSeconds.Should().BeNull();
        read.DefaultExercises[0].Slots.Should().BeNull();
        read.DefaultExercises[0].SupersetGroup.Should().BeNull();
        read.DefaultExercises[0].Sets[0].RepsMax.Should().BeNull();
    }

    [Fact]
    public void UnsetFormatFields_AreNotWritten_AndSetOnesRoundTrip()
    {
        var plain = new SessionExercise { Sets = [new ExerciseSet { SetNumber = 1, Reps = 5 }] }.ToBsonDocument();
        plain.Contains("slots").Should().BeFalse();
        plain.Contains("supersetGroup").Should().BeFalse();
        plain["sets"].AsBsonArray[0].AsBsonDocument.Contains("repsMax").Should().BeFalse();

        var full = new SessionExercise
        {
            Slots = [2, 4],
            SupersetGroup = 3,
            Sets = [new ExerciseSet { SetNumber = 1, Reps = 6, RepsMax = 8 }],
        }.ToBsonDocument();
        var read = BsonSerializer.Deserialize<SessionExercise>(full);

        read.Slots.Should().Equal(2, 4);
        read.SupersetGroup.Should().Be(3);
        read.Sets[0].RepsMax.Should().Be(8);
    }
}
