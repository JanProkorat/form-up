using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;

namespace FormUp.Tests.Endpoints.Exercises;

/// <summary>
/// Real-pipeline checks for the exercise model of #2492: validation is wired on create, update and search,
/// and one coach's private exercise stays invisible to another while a shared one is readable but not editable.
/// </summary>
[Collection(TestCollection.Name)]
public class ExerciseVisibilityIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static object Body(string name, string visibility) => new
    {
        Name = name,
        MainMuscles = new[] { "Chest" },
        AlsoWorkedMuscles = new[] { "Triceps" },
        Equipment = new[] { "Barbell", "Bench" },
        Category = "Strength",
        Difficulty = "Intermediate",
        InstructionSteps = new[] { "Lie back.", "Press the bar up." },
        Visibility = visibility,
    };

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    [Fact]
    public async Task Create_EmptyMainMuscles_Returns400()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PostAsJsonAsync("/exercises", new { Name = "No muscles", MainMuscles = Array.Empty<string>() }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Create_SystemVisibilityFromCoach_Returns400()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PostAsJsonAsync("/exercises", Body($"Sneaky {Guid.NewGuid():N}", "System"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Update_EmptyMainMuscles_Returns400()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PutAsJsonAsync(
            $"/exercises/{Guid.NewGuid()}",
            new { Name = "No muscles", Version = 1, MainMuscles = Array.Empty<string>() },
            Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Theory]
    [InlineData("bodyPart=Nope")]
    [InlineData("equipment=Nope")]
    [InlineData("category=Nope")]
    [InlineData("owner=Nope")]
    [InlineData("difficulty=Nope")]
    [InlineData("owner=Mine&owner=Shared&owner=System&owner=Mine")]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    public async Task Search_InvalidParameter_Returns400(string query)
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.GetAsync($"/exercises/search?{query}", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Delete_OwnExerciseWithVersionInQuery_Returns204_AndExerciseIsGone()
    {
        // The generated clients send a body as Content-Type */*, which is never JSON-bound: Version must be a query parameter.
        using var swaggerClient = factory.CreateClient();
        using var swagger = JsonDocument.Parse(await swaggerClient.GetStringAsync("/swagger/v1/swagger.json", Ct));
        var paths = swagger.RootElement.GetProperty("paths");
        var operation = paths.GetProperty("/exercises/{exerciseId}").GetProperty("delete");
        operation.TryGetProperty("requestBody", out _).Should().BeFalse();
        operation.GetProperty("parameters").EnumerateArray()
            .Should().Contain(p => p.GetProperty("in").GetString() == "query"
                && string.Equals(p.GetProperty("name").GetString(), "version", StringComparison.OrdinalIgnoreCase));

        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var created = await ReadAsync(await coach.Http.PostAsJsonAsync("/exercises", Body($"Doomed {Guid.NewGuid():N}", "Mine"), Ct));
        var exerciseId = created.GetProperty("exerciseId").GetGuid();

        var delete = await coach.Http.DeleteAsync($"/exercises/{exerciseId}?version=1", Ct);

        delete.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await coach.Http.GetAsync($"/exercises/{exerciseId}", Ct)).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task OtherCoachesMineExercise_IsHiddenWhileSharedIsReadableButNotEditable()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mineName = $"Private {Guid.NewGuid():N}";
        var sharedName = $"Shared {Guid.NewGuid():N}";

        var mine = await ReadAsync(await owner.Http.PostAsJsonAsync("/exercises", Body(mineName, "Mine"), Ct));
        var shared = await ReadAsync(await owner.Http.PostAsJsonAsync("/exercises", Body(sharedName, "Shared"), Ct));
        var mineId = mine.GetProperty("exerciseId").GetGuid();
        var sharedId = shared.GetProperty("exerciseId").GetGuid();

        mine.GetProperty("isOwner").GetBoolean().Should().BeTrue();

        // Another coach: Mine is a 404 and absent from search, Shared is readable.
        (await other.Http.GetAsync($"/exercises/{mineId}", Ct)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var sharedDetail = await other.Http.GetAsync($"/exercises/{sharedId}", Ct);
        sharedDetail.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = await ReadAsync(sharedDetail);
        detail.GetProperty("isOwner").GetBoolean().Should().BeFalse();
        detail.GetProperty("equipment").EnumerateArray().Select(e => e.GetString())
            .Should().Equal("Barbell", "Bench");
        detail.GetProperty("instructionSteps").GetArrayLength().Should().Be(2);

        var searchPrivate = await other.Http.GetAsync($"/exercises/search?q={mineName}", Ct);
        (await ReadAsync(searchPrivate)).GetProperty("exercises").GetArrayLength().Should().Be(0);

        var searchShared = await other.Http.GetAsync($"/exercises/search?q={sharedName}&owner=Shared", Ct);
        searchShared.Headers.GetValues("X-Total-Count").Single().Should().Be("1");
        (await ReadAsync(searchShared)).GetProperty("exercises").EnumerateArray()
            .Select(e => e.GetProperty("name").GetString()).Should().Equal(sharedName);

        // Another coach cannot edit, delete or upload to the shared exercise.
        var update = await other.Http.PutAsJsonAsync(
            $"/exercises/{sharedId}",
            new
            {
                Name = "Hijacked",
                Version = shared.GetProperty("version").GetInt32(),
                MainMuscles = new[] { "Chest" },
                Category = "Strength",
                Difficulty = "Intermediate",
            },
            Ct);
        update.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await update.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.ExerciseNotOwned);

        var delete = await other.Http.DeleteAsync($"/exercises/{sharedId}?Version=1", Ct);
        delete.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await delete.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.ExerciseNotOwned);

        var upload = await other.Http.PostAsJsonAsync($"/exercises/{sharedId}/upload-url", new { ContentType = "image/jpeg" }, Ct);
        upload.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await upload.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.ExerciseNotOwned);
    }

    [Fact]
    public async Task UploadUrl_VideoContentType_Returns400InvalidContentType()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var created = await ReadAsync(await owner.Http.PostAsJsonAsync("/exercises", Body($"Upload {Guid.NewGuid():N}", "Mine"), Ct));
        var exerciseId = created.GetProperty("exerciseId").GetGuid();

        var upload = await owner.Http.PostAsJsonAsync($"/exercises/{exerciseId}/upload-url", new { ContentType = "video/mp4" }, Ct);

        upload.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await upload.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.InvalidExerciseUploadContentType);
    }
}
