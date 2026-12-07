using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Create, get and update of a workout template carrying the format fields (EMOM minutes, Tabata
/// rounds, supersets, rep ranges, rest defaults) against the real pipeline and Mongo.
/// </summary>
[Collection(TestCollection.Name)]
public class WorkoutTemplateFormatRoundTripTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static object Exercise(int order, int[]? slots, int? group, int reps, int? repsMax) => new
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = $"Exercise {order}",
        Order = order,
        Notes = $"note {order}",
        Slots = slots,
        SupersetGroup = group,
        Sets = new[] { new { SetNumber = 1, Reps = reps, RepsMax = repsMax } },
    };

    private static object Body(string format, bool updated, int? version = null)
    {
        var isStandard = format == "Standard";
        return new
        {
            Name = $"wf{Guid.NewGuid():N}",
            Version = version,
            DefaultFormat = format,
            DefaultFormatConfig = format switch
            {
                "EMOM" => new { IntervalSeconds = 60, TotalRounds = 10 },
                "Tabata" => new { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8 },
                _ => (object?)null,
            },
            RestBetweenSetsSeconds = isStandard ? updated ? 120 : 90 : (int?)null,
            RestBetweenExercisesSeconds = isStandard ? updated ? 45 : 30 : (int?)null,
            DefaultExercises = isStandard
                ? new[]
                {
                    Exercise(1, null, 1, 6, 8),
                    Exercise(2, null, 1, 10, updated ? 15 : 12),
                    Exercise(3, null, null, 5, null),
                }
                : new[]
                {
                    Exercise(1, updated ? [3, 1] : [1, 5], null, 10, null),
                    Exercise(2, updated ? [2] : [2, 6], null, 10, null),
                    Exercise(3, null, null, 10, null),
                },
        };
    }

    private static void AssertFormatFields(JsonElement template, string format, bool updated)
    {
        var exercises = template.GetProperty("defaultExercises").EnumerateArray().ToList();
        exercises.Select(e => e.GetProperty("notes").GetString()).Should().Equal("note 1", "note 2", "note 3");

        if (format == "Standard")
        {
            template.GetProperty("restBetweenSetsSeconds").GetInt32().Should().Be(updated ? 120 : 90);
            template.GetProperty("restBetweenExercisesSeconds").GetInt32().Should().Be(updated ? 45 : 30);
            exercises.Select(e => e.GetProperty("supersetGroup").ValueKind)
                .Should().Equal(JsonValueKind.Number, JsonValueKind.Number, JsonValueKind.Null);
            var set = exercises[1].GetProperty("sets")[0];
            set.GetProperty("reps").GetInt32().Should().Be(10);
            set.GetProperty("repsMax").GetInt32().Should().Be(updated ? 15 : 12);
            exercises[2].GetProperty("sets")[0].GetProperty("repsMax").ValueKind.Should().Be(JsonValueKind.Null);
            return;
        }

        int[] Slots(int index) => exercises[index].GetProperty("slots").EnumerateArray().Select(s => s.GetInt32()).ToArray();

        Slots(0).Should().Equal(updated ? [1, 3] : [1, 5]);
        Slots(1).Should().Equal(updated ? [2] : [2, 6]);
        exercises[2].GetProperty("slots").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Theory]
    [InlineData("EMOM")]
    [InlineData("Tabata")]
    [InlineData("Standard")]
    public async Task CreateGetUpdate_FormatFields_RoundTrip(string format)
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);

        var created = await trainer.Http.PostAsJsonAsync("/training/workout-templates", Body(format, updated: false), Ct);
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdBody = await ReadAsync(created);
        AssertFormatFields(createdBody, format, updated: false);

        var id = createdBody.GetProperty("templateId").GetGuid();
        var fetched = await trainer.Http.GetAsync($"/training/workout-templates/{id}", Ct);
        fetched.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertFormatFields(await ReadAsync(fetched), format, updated: false);

        var version = createdBody.GetProperty("version").GetInt32();
        var updatedResponse = await trainer.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", Body(format, updated: true, version), Ct);
        updatedResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var updatedBody = await ReadAsync(updatedResponse);
        updatedBody.GetProperty("version").GetInt32().Should().Be(version + 1);
        AssertFormatFields(updatedBody, format, updated: true);

        var refetched = await trainer.Http.GetAsync($"/training/workout-templates/{id}", Ct);
        AssertFormatFields(await ReadAsync(refetched), format, updated: true);
    }

    [Fact]
    public async Task Update_ShrinkingTotalRoundsBelowASlot_Returns400()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var created = await trainer.Http.PostAsJsonAsync("/training/workout-templates", Body("EMOM", updated: false), Ct);
        var createdBody = await ReadAsync(created);

        var shrunk = new
        {
            Name = "shrunk",
            Version = createdBody.GetProperty("version").GetInt32(),
            DefaultFormat = "EMOM",
            DefaultFormatConfig = new { IntervalSeconds = 60, TotalRounds = 4 },
            DefaultExercises = new[] { Exercise(1, [1, 5], null, 10, null) },
        };

        var response = await trainer.Http.PutAsJsonAsync(
            $"/training/workout-templates/{createdBody.GetProperty("templateId").GetGuid()}", shrunk, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
