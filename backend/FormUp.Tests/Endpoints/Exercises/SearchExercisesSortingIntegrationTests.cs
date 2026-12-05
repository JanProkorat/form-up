using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Real-Mongo checks for the exercise list: the video link is exposed, and sorting happens before paging.
/// </summary>
[Collection(TestCollection.Name)]
public class SearchExercisesSortingIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static object Body(string name, string? videoUrl = null) => new
    {
        Name = name,
        MainMuscles = new[] { "Chest" },
        Equipment = new[] { "Barbell" },
        Category = "Strength",
        Difficulty = "Intermediate",
        VideoUrl = videoUrl,
        Visibility = "Mine",
    };

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static string[] Names(JsonElement page) =>
        page.GetProperty("exercises").EnumerateArray().Select(e => e.GetProperty("name").GetString()!).ToArray();

    [Fact]
    public async Task Search_ReturnsVideoUrlForVideoExerciseAndNullForPictureOnly()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var prefix = $"Vid{Guid.NewGuid():N}";
        const string link = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

        (await coach.Http.PostAsJsonAsync("/exercises", Body($"{prefix} video", link), Ct)).EnsureSuccessStatusCode();
        (await coach.Http.PostAsJsonAsync("/exercises", Body($"{prefix} plain"), Ct)).EnsureSuccessStatusCode();

        var page = await ReadAsync(await coach.Http.GetAsync($"/exercises/search?q={prefix}", Ct));
        var byName = page.GetProperty("exercises").EnumerateArray()
            .ToDictionary(e => e.GetProperty("name").GetString()!);

        byName[$"{prefix} video"].GetProperty("videoUrl").GetString().Should().Be(link);
        byName[$"{prefix} plain"].GetProperty("videoUrl").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Fact]
    public async Task Search_SortByNameDescending_ReturnsGlobalOrderAcrossPages()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var prefix = $"Srt{Guid.NewGuid():N}";

        // Mixed case proves the sort is case-insensitive.
        foreach (var suffix in new[] { "Bravo", "charlie", "alpha" })
        {
            (await coach.Http.PostAsJsonAsync("/exercises", Body($"{prefix} {suffix}"), Ct)).EnsureSuccessStatusCode();
        }

        var first = await coach.Http.GetAsync($"/exercises/search?q={prefix}&sortBy=Name&sortDirection=Descending&pageSize=2&page=1", Ct);
        var second = await coach.Http.GetAsync($"/exercises/search?q={prefix}&sortBy=Name&sortDirection=Descending&pageSize=2&page=2", Ct);

        first.Headers.GetValues("X-Total-Count").Single().Should().Be("3");
        Names(await ReadAsync(first)).Should().Equal($"{prefix} charlie", $"{prefix} Bravo");
        Names(await ReadAsync(second)).Should().Equal($"{prefix} alpha");

        var ascending = await ReadAsync(await coach.Http.GetAsync($"/exercises/search?q={prefix}", Ct));
        Names(ascending).Should().Equal($"{prefix} alpha", $"{prefix} Bravo", $"{prefix} charlie");
    }
}
