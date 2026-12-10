using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Real-Mongo checks for the multi-value exercise filters (#2624). The mocked collection ignores
/// filters, so OR within a filter, AND across filters and the owner union are proven here through
/// real query strings, which also proves the repeated-parameter binding.
/// </summary>
[Collection(TestCollection.Name)]
public class SearchExercisesFilterIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static object Body(
        string name, string muscle, string equipment, string category, string difficulty, string visibility = "Mine") => new
    {
        Name = name,
        MainMuscles = new[] { muscle },
        Equipment = new[] { equipment },
        Category = category,
        Difficulty = difficulty,
        Visibility = visibility,
    };

    private static async Task<string[]> NamesAsync(HttpClient http, string query)
    {
        var response = await http.GetAsync($"/exercises/search?{query}", Ct);
        response.EnsureSuccessStatusCode();
        var page = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        return page.GetProperty("exercises").EnumerateArray()
            .Select(e => e.GetProperty("name").GetString()!).Order().ToArray();
    }

    [Fact]
    public async Task Search_RepeatedFilterParams_OrWithinAFilterAndAndAcrossFilters()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"Flt{Guid.NewGuid():N}";

        (await me.Http.PostAsJsonAsync("/exercises",
            Body($"{token} press", "Chest", "Barbell", "Strength", "Beginner"), Ct)).EnsureSuccessStatusCode();
        (await me.Http.PostAsJsonAsync("/exercises",
            Body($"{token} row", "Back", "Dumbbells", "Strength", "Intermediate"), Ct)).EnsureSuccessStatusCode();
        (await me.Http.PostAsJsonAsync("/exercises",
            Body($"{token} squat", "Quadriceps", "Barbell", "Cardio", "Advanced"), Ct)).EnsureSuccessStatusCode();
        (await other.Http.PostAsJsonAsync("/exercises",
            Body($"{token} shared", "Chest", "Barbell", "Strength", "Beginner", "Shared"), Ct)).EnsureSuccessStatusCode();

        // Omitted filters leave everything the caller can read.
        (await NamesAsync(me.Http, $"q={token}")).Should()
            .Equal($"{token} press", $"{token} row", $"{token} shared", $"{token} squat");

        // OR within each filter.
        (await NamesAsync(me.Http, $"q={token}&bodyPart=Chest&bodyPart=Back")).Should()
            .Equal($"{token} press", $"{token} row", $"{token} shared");
        (await NamesAsync(me.Http, $"q={token}&equipment=Dumbbells&equipment=Barbell")).Should()
            .Equal($"{token} press", $"{token} row", $"{token} shared", $"{token} squat");
        (await NamesAsync(me.Http, $"q={token}&category=Cardio&category=Strength")).Should()
            .HaveCount(4);
        (await NamesAsync(me.Http, $"q={token}&difficulty=Beginner&difficulty=Advanced")).Should()
            .Equal($"{token} press", $"{token} shared", $"{token} squat");

        // AND across filters.
        (await NamesAsync(me.Http, $"q={token}&bodyPart=Chest&bodyPart=Quadriceps&equipment=Barbell&difficulty=Advanced")).Should()
            .Equal($"{token} squat");
        (await NamesAsync(me.Http, $"q={token}&bodyPart=Back&category=Cardio")).Should().BeEmpty();

        // Owner values are unioned.
        (await NamesAsync(me.Http, $"q={token}&owner=Mine")).Should()
            .Equal($"{token} press", $"{token} row", $"{token} squat");
        (await NamesAsync(me.Http, $"q={token}&owner=Shared")).Should().Equal($"{token} shared");
        (await NamesAsync(me.Http, $"q={token}&owner=Mine&owner=Shared")).Should()
            .Equal($"{token} press", $"{token} row", $"{token} shared", $"{token} squat");
    }
}
