using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for the session library API: owner tabs and per-tab counts, list card fields,
/// filters, old documents, empty create, the duration override, source-workout links, the Public
/// guard and versioned delete. The mocked collection ignores filters, so they are proven here.
/// </summary>
[Collection(TestCollection.Name)]
public class SessionLibraryIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static string Token() => $"ss{Guid.NewGuid():N}";

    private async Task<Guid> InsertExerciseAsync(
        MuscleGroup muscle, ExerciseVisibility visibility = ExerciseVisibility.System, Guid? ownerId = null)
    {
        var externalId = Guid.NewGuid();
        await Mongo.Exercises.InsertOneAsync(new Exercise
        {
            ExternalId = externalId,
            Name = $"Session test exercise {externalId:N}",
            MainMuscles = [muscle],
            Visibility = visibility,
            TrainerId = ownerId,
            DateCreated = DateTime.UtcNow,
        }, cancellationToken: Ct);
        return externalId;
    }

    private static object Exercise(Guid exerciseId, string name = "Bench press", int order = 1, int reps = 5) => new
    {
        ExerciseExternalId = exerciseId,
        ExerciseName = name,
        Order = order,
        Sets = new[] { new { SetNumber = 1, Reps = reps } },
    };

    private static object Block(Guid workoutId, Guid exerciseId, string? format = null, object? config = null, int order = 0, int reps = 5) => new
    {
        WorkoutId = workoutId,
        Order = order,
        Name = "Block",
        Format = format,
        FormatConfig = config,
        Exercises = new[] { Exercise(exerciseId, reps: reps) },
    };

    private static object Session(
        string name,
        string visibility = "Private",
        string level = "Beginner",
        int? estimated = null,
        string format = "Standard",
        object? formatConfig = null,
        object[]? workouts = null,
        object[]? standalone = null,
        object[]? sources = null,
        int? version = null) => new
    {
        Name = name,
        Difficulty = level,
        Visibility = visibility,
        EstimatedDurationMinutes = estimated,
        Format = format,
        FormatConfig = formatConfig,
        Workouts = workouts ?? [],
        StandaloneExercises = standalone ?? [],
        WorkoutSources = sources ?? [],
        Version = version ?? 0,
    };

    private static async Task<JsonElement> CreateAsync(HttpClient http, object body)
    {
        var response = await http.PostAsJsonAsync("/training/session-templates", body, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return await ReadAsync(response);
    }

    private static async Task<Guid> CreateIdAsync(HttpClient http, object body) =>
        (await CreateAsync(http, body)).GetProperty("templateId").GetGuid();

    private static async Task<(Guid Id, string Name)> CreateWorkoutAsync(HttpClient http, string visibility, Guid exerciseId, int reps = 5)
    {
        var name = $"Source workout {Guid.NewGuid():N}";
        var response = await http.PostAsJsonAsync("/training/workout-templates", new
        {
            Name = name,
            Visibility = visibility,
            DefaultExercises = new[] { Exercise(exerciseId, reps: reps) },
        }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return ((await ReadAsync(response)).GetProperty("templateId").GetGuid(), name);
    }

    private static async Task<JsonElement> ListAsync(HttpClient http, string query)
    {
        var response = await http.GetAsync($"/training/session-templates?{query}", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        return await ReadAsync(response);
    }

    private static async Task<List<string>> ListNamesAsync(HttpClient http, string query) =>
        (await ListAsync(http, query)).GetProperty("templates").EnumerateArray()
            .Select(t => t.GetProperty("name").GetString()!).Order().ToList();

    [Fact]
    public async Task List_OwnerTabs_NeverShowOthersPrivateInItemsOrCounts()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = Token();

        await CreateAsync(me.Http, Session($"{token} mine private"));
        await CreateAsync(me.Http, Session($"{token} mine public", "Public"));
        await CreateAsync(other.Http, Session($"{token} other private"));
        await CreateAsync(other.Http, Session($"{token} other public", "Public"));

        (await ListNamesAsync(me.Http, $"search={token}")).Should()
            .Equal($"{token} mine private", $"{token} mine public", $"{token} other public");
        (await ListNamesAsync(me.Http, $"search={token}&owner=Mine")).Should()
            .Equal($"{token} mine private", $"{token} mine public");
        (await ListNamesAsync(me.Http, $"search={token}&owner=Public")).Should()
            .Equal($"{token} other public");

        // Counts hold for every selected tab and never include the other coach's private session.
        foreach (var tab in new[] { "All", "Mine", "Public" })
        {
            var counts = (await ListAsync(me.Http, $"search={token}&owner={tab}")).GetProperty("tabCounts");
            counts.GetProperty("all").GetInt64().Should().Be(3);
            counts.GetProperty("mine").GetInt64().Should().Be(2);
            counts.GetProperty("public").GetInt64().Should().Be(1);
        }
    }

    [Fact]
    public async Task List_Items_CarryCardFieldsAndOwnerName()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var chest = await InsertExerciseAsync(MuscleGroup.Chest);
        var legs = await InsertExerciseAsync(MuscleGroup.Quadriceps);
        var token = Token();

        await CreateAsync(me.Http, Session(
            $"{token} own",
            level: "Intermediate",
            workouts: [Block(Guid.NewGuid(), chest, "AMRAP", new { TimeCapSeconds = 720 })],
            standalone: [Exercise(legs, order: 10)]));
        await CreateAsync(other.Http, Session($"{token} theirs", "Public"));

        var items = (await ListAsync(me.Http, $"search={token}")).GetProperty("templates").EnumerateArray()
            .ToDictionary(t => t.GetProperty("name").GetString()!);

        var own = items[$"{token} own"];
        own.GetProperty("isOwn").GetBoolean().Should().BeTrue();
        own.GetProperty("ownerName").ValueKind.Should().Be(JsonValueKind.Null);
        own.GetProperty("difficulty").GetString().Should().Be("Intermediate");
        own.GetProperty("blockCount").GetInt32().Should().Be(2);
        own.GetProperty("standaloneExerciseCount").GetInt32().Should().Be(1);
        own.GetProperty("exerciseCount").GetInt32().Should().Be(2);
        own.GetProperty("bodyParts").EnumerateArray().Select(p => p.GetString()).Should().BeEquivalentTo("Chest", "Quadriceps");
        own.GetProperty("formats").EnumerateArray().Select(f => f.GetProperty("format").GetString())
            .Should().BeEquivalentTo("AMRAP", "Standard");
        own.GetProperty("formats").EnumerateArray().First(f => f.GetProperty("format").GetString() == "AMRAP")
            .GetProperty("formatConfig").GetProperty("timeCapSeconds").GetInt32().Should().Be(720);
        // 720 s block cap + one standalone set (45 s + 60 s rest) = 825 s -> 14 minutes.
        own.GetProperty("computedDurationMinutes").GetInt32().Should().Be(14);
        own.GetProperty("durationMinutes").GetInt32().Should().Be(14);
        own.GetProperty("estimatedDurationMinutes").ValueKind.Should().Be(JsonValueKind.Null);
        own.GetProperty("version").GetInt32().Should().Be(1);
        own.GetProperty("updatedAt").GetDateTimeOffset().UtcDateTime.Should().BeAfter(DateTime.UtcNow.AddMinutes(-5));

        var theirs = items[$"{token} theirs"];
        theirs.GetProperty("isOwn").GetBoolean().Should().BeFalse();
        theirs.GetProperty("ownerName").GetString().Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task List_Filters_NarrowInTheDatabaseSoCountAndPagingAreExact()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = Token();
        var chest = await InsertExerciseAsync(MuscleGroup.Chest);
        var legs = await InsertExerciseAsync(MuscleGroup.Quadriceps);

        await CreateAsync(me.Http, Session($"{token} chest", level: "Intermediate",
            workouts: [Block(Guid.NewGuid(), chest, "AMRAP", new { TimeCapSeconds = 720 })]));
        await CreateAsync(me.Http, Session($"{token} legs",
            workouts: [Block(Guid.NewGuid(), legs, "EMOM", new { IntervalSeconds = 60, TotalRounds = 10 })]));
        // Block without its own format inherits the session AMRAP; the override (45) beats the computed 6.
        await CreateAsync(me.Http, Session($"{token} inherit", estimated: 45, format: "AMRAP",
            formatConfig: new { TimeCapSeconds = 360 }, workouts: [Block(Guid.NewGuid(), legs)]));
        await CreateAsync(me.Http, Session($"{token} empty"));

        (await ListNamesAsync(me.Http, $"search={token}&bodyPart=Chest")).Should().Equal($"{token} chest");
        (await ListNamesAsync(me.Http, $"search={token}&bodyPart=Quadriceps")).Should().Equal($"{token} inherit", $"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&format=AMRAP")).Should().Equal($"{token} chest", $"{token} inherit");
        (await ListNamesAsync(me.Http, $"search={token}&format=EMOM")).Should().Equal($"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&format=Tabata")).Should().BeEmpty();
        (await ListNamesAsync(me.Http, $"search={token}&difficulty=Intermediate")).Should().Equal($"{token} chest");
        (await ListNamesAsync(me.Http, $"search={token}&duration=From31To45")).Should().Equal($"{token} inherit");
        (await ListNamesAsync(me.Http, $"search={token}&duration=UpTo30")).Should()
            .Equal($"{token} chest", $"{token} empty", $"{token} legs");

        // Several values: OR within a filter. Non-contiguous buckets leave out the 45-minute session.
        (await ListNamesAsync(me.Http, $"search={token}&duration=UpTo30&duration=Over60")).Should()
            .Equal($"{token} chest", $"{token} empty", $"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&bodyPart=Chest&bodyPart=Quadriceps")).Should()
            .Equal($"{token} chest", $"{token} inherit", $"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&format=AMRAP&format=EMOM")).Should()
            .Equal($"{token} chest", $"{token} inherit", $"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&difficulty=Intermediate&difficulty=Beginner")).Should()
            .HaveCount(4);

        // AND across filters.
        (await ListNamesAsync(me.Http, $"search={token}&bodyPart=Quadriceps&bodyPart=Chest&format=EMOM")).Should()
            .Equal($"{token} legs");
        (await ListNamesAsync(me.Http, $"search={token}&format=AMRAP&duration=From31To45")).Should()
            .Equal($"{token} inherit");

        // The per-tab counts honour the same filters.
        var counts = (await ListAsync(me.Http, $"search={token}&bodyPart=Chest&bodyPart=Quadriceps"))
            .GetProperty("tabCounts");
        counts.GetProperty("mine").GetInt64().Should().Be(3);
        counts.GetProperty("public").GetInt64().Should().Be(0);
        counts.GetProperty("all").GetInt64().Should().Be(3);

        var paged = await me.Http.GetAsync($"/training/session-templates?search={token}&pageSize=1&page=2", Ct);
        paged.Headers.GetValues("X-Total-Count").Single().Should().Be("4");
        (await ReadAsync(paged)).GetProperty("templates").GetArrayLength().Should().Be(1);

        foreach (var invalid in new[]
        {
            "duration=Forever",
            "owner=Nobody",
            "duration=UpTo30&duration=From31To45&duration=From46To60&duration=Over60&duration=UpTo30"
        })
        {
            (await me.Http.GetAsync($"/training/session-templates?{invalid}", Ct))
                .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }
    }

    [Fact]
    public async Task List_DocumentWithoutComputedMinutesOrSources_ListsAndReadsWith200()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var externalId = Guid.NewGuid();
        var name = Token();
        var raw = Mongo.SessionTemplates.Database.GetCollection<BsonDocument>(MongoCollections.SessionTemplates);
        await raw.InsertOneAsync(new BsonDocument
        {
            { "externalId", new BsonBinaryData(externalId, GuidRepresentation.Standard) },
            { "ownerId", new BsonBinaryData(Guid.NewGuid(), GuidRepresentation.Standard) },
            { "name", name },
            { "difficulty", "Beginner" },
            { "format", "Standard" },
            { "workouts", new BsonArray() },
            { "exercises", new BsonArray() },
            { "visibility", "Public" },
            { "dateCreated", DateTime.UtcNow },
            { "version", 1 },
        }, cancellationToken: Ct);

        (await ListNamesAsync(me.Http, $"search={name}")).Should().Equal(name);
        (await ListNamesAsync(me.Http, $"search={name}&duration=Over60")).Should().BeEmpty();

        var detail = await me.Http.GetAsync($"/training/session-templates/{externalId}", Ct);
        detail.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadAsync(detail)).GetProperty("workoutSources").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Create_EmptySession_Returns201WithZeroComputedMinutes()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);

        var created = await CreateAsync(me.Http, Session(Token()));

        created.GetProperty("workouts").GetArrayLength().Should().Be(0);
        created.GetProperty("computedDurationMinutes").GetInt32().Should().Be(0);
        created.GetProperty("estimatedDurationMinutes").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Fact]
    public async Task Update_DurationOverride_IsStoredClearedWithNullAndRefusedWhenNotPositive()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await InsertExerciseAsync(MuscleGroup.Chest);
        var blocks = new[] { Block(Guid.NewGuid(), exerciseId, "AMRAP", new { TimeCapSeconds = 720 }) };
        var name = Token();

        var created = await CreateAsync(me.Http, Session(name, estimated: 45, workouts: blocks));
        var id = created.GetProperty("templateId").GetGuid();
        created.GetProperty("estimatedDurationMinutes").GetInt32().Should().Be(45);
        created.GetProperty("computedDurationMinutes").GetInt32().Should().Be(12);

        var cleared = await me.Http.PutAsJsonAsync(
            $"/training/session-templates/{id}", Session(name, workouts: blocks, version: 1), Ct);
        cleared.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ReadAsync(cleared);
        body.GetProperty("estimatedDurationMinutes").ValueKind.Should().Be(JsonValueKind.Null);
        body.GetProperty("computedDurationMinutes").GetInt32().Should().Be(12);

        (await me.Http.PutAsJsonAsync(
                $"/training/session-templates/{id}", Session(name, estimated: 0, workouts: blocks, version: 2), Ct))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PublicGuard_PrivateExercise_Returns409NamingItOnCreateAndOnUpdateToPublic()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var othersPrivate = await InsertExerciseAsync(MuscleGroup.Chest, ExerciseVisibility.Mine, other.UserId);
        var systemExercise = await InsertExerciseAsync(MuscleGroup.Chest);

        var refused = await me.Http.PostAsJsonAsync("/training/session-templates", Session(
            Token(), "Public", standalone: [Exercise(othersPrivate, "Snapshot name", order: 10)]), Ct);

        refused.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await ReadAsync(refused);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateHasPrivateContent);
        json.GetProperty("privateExercises").EnumerateArray().Single().GetProperty("name").GetString().Should().Be("Snapshot name");

        // A system exercise is fine in a Public session; a private one is fine in a Private session.
        await CreateAsync(me.Http, Session(Token(), "Public", standalone: [Exercise(systemExercise, order: 10)]));
        var name = Token();
        var id = await CreateIdAsync(me.Http, Session(name, standalone: [Exercise(othersPrivate, order: 10)]));

        var toPublic = await me.Http.PutAsJsonAsync($"/training/session-templates/{id}", Session(
            name, "Public", standalone: [Exercise(othersPrivate, order: 10)], version: 1), Ct);

        toPublic.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReadAsync(toPublic)).GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateHasPrivateContent);
        var stored = await Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.Version.Should().Be(1);
    }

    [Fact]
    public async Task PublicGuard_BlockCopiedFromPrivateWorkout_Returns409NamingTheStoredSourceName()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await InsertExerciseAsync(MuscleGroup.Chest);
        var (workoutId, workoutName) = await CreateWorkoutAsync(me.Http, "Private", exerciseId);
        var blockId = Guid.NewGuid();
        object[] blocks = [Block(blockId, exerciseId)];
        object[] sources = [new { WorkoutId = blockId, SourceWorkoutId = workoutId }];

        var refused = await me.Http.PostAsJsonAsync(
            "/training/session-templates", Session(Token(), "Public", workouts: blocks, sources: sources), Ct);

        refused.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await ReadAsync(refused);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateHasPrivateContent);
        var offender = json.GetProperty("privateWorkouts").EnumerateArray().Single();
        offender.GetProperty("name").GetString().Should().Be(workoutName);
        offender.GetProperty("workoutId").GetGuid().Should().Be(blockId);

        var name = Token();
        var id = await CreateIdAsync(me.Http, Session(name, workouts: blocks, sources: sources));
        var toPublic = await me.Http.PutAsJsonAsync($"/training/session-templates/{id}", Session(
            name, "Public", workouts: blocks, sources: sources, version: 1), Ct);
        toPublic.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Sources_LinkToAnotherCoachsPrivateWorkout_Returns404WithoutNamingIt()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await InsertExerciseAsync(MuscleGroup.Chest);
        var (othersPrivate, privateName) = await CreateWorkoutAsync(other.Http, "Private", exerciseId);
        var blockId = Guid.NewGuid();

        var response = await me.Http.PostAsJsonAsync("/training/session-templates", Session(
            Token(), workouts: [Block(blockId, exerciseId)], sources: [new { WorkoutId = blockId, SourceWorkoutId = othersPrivate }]), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain(ErrorCodes.SessionSourceWorkoutNotFound)
            .And.NotContain(privateName);
    }

    [Fact]
    public async Task Sources_ChangedFlagFollowsBlockContent_AndCopyKeepsLinksButIsPrivate()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await InsertExerciseAsync(MuscleGroup.Chest);
        var (workoutId, workoutName) = await CreateWorkoutAsync(other.Http, "Public", exerciseId);
        var blockId = Guid.NewGuid();
        object[] sources = [new { WorkoutId = blockId, SourceWorkoutId = workoutId }];
        var name = Token();

        var created = await CreateAsync(me.Http, Session(name, workouts: [Block(blockId, exerciseId)], sources: sources));
        var id = created.GetProperty("templateId").GetGuid();
        var link = created.GetProperty("workoutSources").EnumerateArray().Single();
        link.GetProperty("sourceWorkoutName").GetString().Should().Be(workoutName);
        link.GetProperty("sourceWorkoutId").GetGuid().Should().Be(workoutId);
        link.GetProperty("isChanged").GetBoolean().Should().BeFalse();

        // Editing the block (reps 5 -> 8) flips the flag without another source lookup.
        var edited = await me.Http.PutAsJsonAsync($"/training/session-templates/{id}", Session(
            name, "Public", workouts: [Block(blockId, exerciseId, reps: 8)], sources: sources, version: 1), Ct);
        edited.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadAsync(edited)).GetProperty("workoutSources").EnumerateArray().Single()
            .GetProperty("isChanged").GetBoolean().Should().BeTrue();

        var copy = await other.Http.PostAsJsonAsync($"/training/session-templates/{id}/copy", new { }, Ct);
        copy.StatusCode.Should().Be(HttpStatusCode.Created);
        var copyJson = await ReadAsync(copy);
        copyJson.GetProperty("visibility").GetString().Should().Be("Private");
        var copiedLink = copyJson.GetProperty("workoutSources").EnumerateArray().Single();
        copiedLink.GetProperty("sourceWorkoutId").GetGuid().Should().Be(workoutId);
        copiedLink.GetProperty("isChanged").GetBoolean().Should().BeTrue();
    }

    [Fact]
    public async Task Delete_RequiresVersion_StaleVersionReturns409AndKeepsTheDocument()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var id = await CreateIdAsync(me.Http, Session(Token()));

        (await me.Http.DeleteAsync($"/training/session-templates/{id}", Ct))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var stale = await me.Http.DeleteAsync($"/training/session-templates/{id}?version=2", Ct);
        stale.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReadAsync(stale)).GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateVersionConflict);
        (await me.Http.GetAsync($"/training/session-templates/{id}", Ct)).StatusCode.Should().Be(HttpStatusCode.OK);

        (await me.Http.DeleteAsync($"/training/session-templates/{id}?version=1", Ct))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await me.Http.GetAsync($"/training/session-templates/{id}", Ct)).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
