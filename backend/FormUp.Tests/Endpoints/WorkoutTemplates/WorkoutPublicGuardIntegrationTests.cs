using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Real-Mongo checks for the public-workout rules: a Public workout refuses Mine exercises, an
/// exercise cannot turn Mine while one of the owner's Public workouts uses it, the Tabata goal and
/// the caller's tags on the workout response.
/// </summary>
[Collection(TestCollection.Name)]
public class WorkoutPublicGuardIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static async Task<Guid> CreateExerciseAsync(HttpClient http, string visibility)
    {
        var response = await http.PostAsJsonAsync("/exercises", new
        {
            Name = $"Guard exercise {Guid.NewGuid():N}",
            MainMuscles = new[] { "Chest" },
            Category = "Strength",
            Difficulty = "Intermediate",
            Visibility = visibility,
        }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await ReadAsync(response)).GetProperty("exerciseId").GetGuid();
    }

    private static object Exercise(Guid id, string name, int order, string? goal = null) => new
    {
        ExerciseExternalId = id,
        ExerciseName = name,
        Order = order,
        Goal = goal,
        Sets = Array.Empty<object>(),
    };

    private static object WorkoutBody(string visibility, object[] exercises, string? format = null) => new
    {
        Name = $"Guard workout {Guid.NewGuid():N}",
        Visibility = visibility,
        DefaultFormat = format,
        DefaultFormatConfig = format == "Tabata" ? new { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8 } : null,
        DefaultExercises = exercises,
    };

    private static object UpdateBody(int version, string? visibility, object[] exercises, string? format = null) => new
    {
        Name = $"Guard workout {Guid.NewGuid():N}",
        Version = version,
        Visibility = visibility,
        DefaultFormat = format,
        DefaultFormatConfig = format == "Tabata" ? new { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 8 } : null,
        DefaultExercises = exercises,
    };

    private static async Task<(Guid Id, int Version)> CreateWorkoutAsync(HttpClient http, object body)
    {
        var response = await http.PostAsJsonAsync("/training/workout-templates", body, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var json = await ReadAsync(response);
        return (json.GetProperty("templateId").GetGuid(), json.GetProperty("version").GetInt32());
    }

    private async Task<long> CountWorkoutsAsync(Guid ownerId) =>
        await Mongo.WorkoutTemplates.CountDocumentsAsync(t => t.OwnerTrainerId == ownerId, cancellationToken: Ct);

    [Fact]
    public async Task Create_PublicWithMineExercises_Returns409ListingEachOffenderFromRequestSnapshot()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mineA = await CreateExerciseAsync(me.Http, "Mine");
        var mineB = await CreateExerciseAsync(me.Http, "Mine");
        var shared = await CreateExerciseAsync(me.Http, "Shared");

        var response = await me.Http.PostAsJsonAsync("/training/workout-templates", WorkoutBody(
            "Public", [Exercise(mineA, "Snapshot A", 1), Exercise(shared, "Shared one", 2), Exercise(mineB, "Snapshot B", 3)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await ReadAsync(response);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.WorkoutTemplateHasPrivateExercises);
        json.GetProperty("privateExercises").EnumerateArray()
            .Select(e => (e.GetProperty("exerciseId").GetGuid(), e.GetProperty("name").GetString()))
            .Should().BeEquivalentTo([(mineA, "Snapshot A"), (mineB, "Snapshot B")]);
        (await CountWorkoutsAsync(me.UserId)).Should().Be(0);
    }

    [Fact]
    public async Task Create_PublicWithAnotherCoachsMineExercise_Returns409WithoutLeakingStoredName()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var theirs = await CreateExerciseAsync(other.Http, "Mine");

        var response = await me.Http.PostAsJsonAsync("/training/workout-templates", WorkoutBody(
            "Public", [Exercise(theirs, "My label", 1)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await ReadAsync(response);
        var offender = json.GetProperty("privateExercises").EnumerateArray().Single();
        offender.GetProperty("name").GetString().Should().Be("My label");
        (await response.Content.ReadAsStringAsync(Ct)).Should().NotContain("Guard exercise");
    }

    [Fact]
    public async Task Create_PositiveControls_PublicWithSharedAndPrivateWithMineBothSave()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mine = await CreateExerciseAsync(me.Http, "Mine");
        var shared = await CreateExerciseAsync(me.Http, "Shared");

        await CreateWorkoutAsync(me.Http, WorkoutBody("Public", [Exercise(shared, "Shared", 1)]));
        await CreateWorkoutAsync(me.Http, WorkoutBody("Private", [Exercise(mine, "Mine", 1)]));
    }

    [Fact]
    public async Task Update_PrivateToPublicWithMineExercise_Returns409AndKeepsStoredVersion()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mine = await CreateExerciseAsync(me.Http, "Mine");
        var (id, version) = await CreateWorkoutAsync(me.Http, WorkoutBody("Private", [Exercise(mine, "Mine", 1)]));

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", UpdateBody(version, "Public", [Exercise(mine, "Mine", 1)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReadAsync(response)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateHasPrivateExercises);
        var stored = await Mongo.WorkoutTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);
        stored.Version.Should().Be(version);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
    }

    [Fact]
    public async Task Update_NullVisibilityOnPublicWorkoutAddingMineExercise_Returns409()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mine = await CreateExerciseAsync(me.Http, "Mine");
        var (id, version) = await CreateWorkoutAsync(me.Http, WorkoutBody("Public", []));

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", UpdateBody(version, null, [Exercise(mine, "Mine", 1)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReadAsync(response)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateHasPrivateExercises);
    }

    [Fact]
    public async Task Update_StaleVersionThatWouldAlsoFailPrivateCheck_VersionConflictWins()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var mine = await CreateExerciseAsync(me.Http, "Mine");
        var (id, version) = await CreateWorkoutAsync(me.Http, WorkoutBody("Private", []));

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", UpdateBody(version + 5, "Public", [Exercise(mine, "Mine", 1)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReadAsync(response)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);
    }

    [Fact]
    public async Task Update_PublicWithSharedExercise_Succeeds()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await CreateExerciseAsync(me.Http, "Shared");
        var (id, version) = await CreateWorkoutAsync(me.Http, WorkoutBody("Private", []));

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", UpdateBody(version, "Public", [Exercise(shared, "Shared", 1)]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UpdateExercise_SharedToMineInsideOwnPublicWorkout_Returns409ListingTheWorkout()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await CreateExerciseAsync(me.Http, "Shared");
        var (workoutId, _) = await CreateWorkoutAsync(me.Http, WorkoutBody("Public", [Exercise(shared, "Shared", 1)]));
        var workoutName = (await Mongo.WorkoutTemplates.Find(t => t.ExternalId == workoutId).SingleAsync(Ct)).Name;

        var response = await me.Http.PutAsJsonAsync($"/exercises/{shared}", ExerciseUpdateBody(1, "Mine"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await ReadAsync(response);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.ExerciseUsedInPublicWorkout);
        var listed = json.GetProperty("publicWorkouts").EnumerateArray().Single();
        listed.GetProperty("workoutId").GetGuid().Should().Be(workoutId);
        listed.GetProperty("name").GetString().Should().Be(workoutName);
        json.GetProperty("resolutions").EnumerateArray().Select(r => r.GetString())
            .Should().Equal("MakeWorkoutsPrivate", "RemoveFromWorkouts");
        var stored = await Mongo.Exercises.Find(e => e.ExternalId == shared).SingleAsync(Ct);
        stored.Version.Should().Be(1);
        stored.Visibility.Should().Be(ExerciseVisibility.Shared);
    }

    [Fact]
    public async Task UpdateExercise_SharedToMineWhenOnlyAnotherCoachsPublicWorkoutUsesIt_Succeeds_AndTheOtherWorkoutKeepsACopyAndGoesPrivate()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await CreateExerciseAsync(owner.Http, "Shared");
        var (otherWorkoutId, _) = await CreateWorkoutAsync(other.Http, WorkoutBody("Public", [Exercise(shared, "Shared", 1)]));

        var response = await owner.Http.PutAsJsonAsync($"/exercises/{shared}", ExerciseUpdateBody(1, "Mine"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await Mongo.WorkoutTemplates.Find(t => t.ExternalId == otherWorkoutId).SingleAsync(Ct);
        var copy = stored.ExerciseCopies.Should().ContainSingle().Subject;
        stored.DefaultExercises.Single().ExerciseExternalId.Should().Be(copy.CopyId);
        stored.Attention.Should().ContainSingle(note =>
            note.Reason == WorkoutAttentionReason.ExerciseCopied && note.CopyId == copy.CopyId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.Attention.Select(note => note.Reason).Should().Equal(
            WorkoutAttentionReason.ExerciseCopied, WorkoutAttentionReason.MadePrivate);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        (await db.Notifications.AsNoTracking()
            .CountAsync(n => n.RecipientUserId == other.UserId && n.Type == NotificationType.WorkoutExerciseCopied, Ct))
            .Should().Be(1);
    }

    [Fact]
    public async Task UpdateExercise_MineEditWhenNotInPublicWorkout_AndAlreadyMineEdit_Succeed()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await CreateExerciseAsync(me.Http, "Shared");
        var (workoutId, _) = await CreateWorkoutAsync(me.Http, WorkoutBody("Private", [Exercise(shared, "Shared", 1)]));

        (await me.Http.PutAsJsonAsync($"/exercises/{shared}", ExerciseUpdateBody(1, "Mine"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // Legacy data: a Public workout holds the now-Mine exercise; editing it while it stays Mine is not blocked.
        await Mongo.WorkoutTemplates.UpdateOneAsync(
            t => t.ExternalId == workoutId,
            Builders<FormUp.Application.Domain.Documents.WorkoutTemplate>.Update.Set(t => t.Visibility, LibraryVisibility.Public),
            cancellationToken: Ct);
        (await me.Http.PutAsJsonAsync($"/exercises/{shared}", ExerciseUpdateBody(2, "Mine"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static object ExerciseUpdateBody(int version, string visibility) => new
    {
        Name = $"Guard exercise {Guid.NewGuid():N}",
        Version = version,
        MainMuscles = new[] { "Chest" },
        Category = "Strength",
        Difficulty = "Intermediate",
        Visibility = visibility,
    };

    [Fact]
    public async Task Tabata_GoalRoundTripsTrimmedAndBlankBecomesNull()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await CreateExerciseAsync(me.Http, "Shared");

        var (id, _) = await CreateWorkoutAsync(me.Http, WorkoutBody(
            "Private", [Exercise(exerciseId, "A", 1, "  Max calories  "), Exercise(exerciseId, "B", 2, "   ")], "Tabata"));

        var detail = await ReadAsync(await me.Http.GetAsync($"/training/workout-templates/{id}", Ct));
        var exercises = detail.GetProperty("defaultExercises").EnumerateArray().ToList();
        exercises[0].GetProperty("goal").GetString().Should().Be("Max calories");
        exercises[1].TryGetProperty("goal", out var blank).Should().BeTrue();
        blank.ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Fact]
    public async Task Goal_OnNonTabataWorkout_Returns400WithNotAllowedCode()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await CreateExerciseAsync(me.Http, "Shared");

        var response = await me.Http.PostAsJsonAsync("/training/workout-templates", WorkoutBody(
            "Private", [Exercise(exerciseId, "A", 1, "Max reps")]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.WorkoutFormatFieldNotAllowed);
    }

    [Fact]
    public async Task Goal_LongerThan60Characters_Returns400()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await CreateExerciseAsync(me.Http, "Shared");

        var response = await me.Http.PostAsJsonAsync("/training/workout-templates", WorkoutBody(
            "Private", [Exercise(exerciseId, "A", 1, new string('g', 61))], "Tabata"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task GetAndUpdate_ReturnOnlyTheCallersOwnTagsEvenOnAnotherCoachsPublicWorkout()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (id, version) = await CreateWorkoutAsync(other.Http, WorkoutBody("Public", []));
        var myTag = await CreateTagAsync(me.Http, $"mine{Guid.NewGuid():N}");
        var theirTag = await CreateTagAsync(other.Http, $"theirs{Guid.NewGuid():N}");
        (await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{id}/tags", new { TagIds = new[] { myTag } }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await other.Http.PutAsJsonAsync($"/trainer/workout-templates/{id}/tags", new { TagIds = new[] { theirTag } }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var viewed = await ReadAsync(await me.Http.GetAsync($"/training/workout-templates/{id}", Ct));
        viewed.GetProperty("tags").EnumerateArray().Select(t => t.GetProperty("tagId").GetGuid()).Should().Equal(myTag);

        var updated = await other.Http.PutAsJsonAsync(
            $"/training/workout-templates/{id}", UpdateBody(version, null, []), Ct);
        updated.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadAsync(updated)).GetProperty("tags").EnumerateArray()
            .Select(t => t.GetProperty("tagId").GetGuid()).Should().Equal(theirTag);

        var created = await ReadAsync(await me.Http.PostAsJsonAsync(
            "/training/workout-templates", WorkoutBody("Private", []), Ct));
        created.GetProperty("tags").GetArrayLength().Should().Be(0);
    }

    private static async Task<Guid> CreateTagAsync(HttpClient http, string name)
    {
        var response = await http.PostAsJsonAsync("/trainer/food-tags", new { Name = name, ColorHex = "#3b82f6" }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await ReadAsync(response)).GetProperty("tagId").GetGuid();
    }
}
