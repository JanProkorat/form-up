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

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Real-Mongo checks for the workout library: the owner-plus-public visibility matrix on list, get,
/// update and delete, the list filters, and workout tags. The mocked collection ignores filters,
/// so filter correctness is proven here.
/// </summary>
[Collection(TestCollection.Name)]
public class WorkoutTemplateVisibilityIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static async Task<string?> ErrorCodeAsync(HttpResponseMessage response) =>
        (await ReadAsync(response)).GetProperty("errorCode").GetString();

    private static object Body(string name, string visibility, Guid? exerciseId = null, string? format = null) => new
    {
        Name = name,
        Visibility = visibility,
        DefaultFormat = format,
        DefaultFormatConfig = format is null or "Standard"
            ? null
            : new { IntervalSeconds = 60, TotalRounds = 10 },
        DefaultExercises = exerciseId is null
            ? []
            : new[]
            {
                new
                {
                    ExerciseExternalId = exerciseId.Value,
                    ExerciseName = "Bench press",
                    Order = 1,
                    Sets = new[] { new { SetNumber = 1, Reps = 5 }, new { SetNumber = 2, Reps = 5 } },
                },
            },
    };

    private static object UpdateBody(string name, int version, string? visibility = null) => new
    {
        Name = name,
        Version = version,
        Visibility = visibility,
        DefaultExercises = Array.Empty<object>(),
    };

    private static async Task<Guid> CreateAsync(HttpClient http, object body)
    {
        var response = await http.PostAsJsonAsync("/training/workout-templates", body, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await ReadAsync(response)).GetProperty("templateId").GetGuid();
    }

    /// <summary>Inserts another coach's workout stored without a visibility field, like a pre-visibility document.</summary>
    private async Task<Guid> InsertLegacyWorkoutAsync(Guid ownerId, string name)
    {
        var externalId = Guid.NewGuid();
        var raw = Mongo.WorkoutTemplates.Database.GetCollection<BsonDocument>(MongoCollections.WorkoutTemplates);
        await raw.InsertOneAsync(new BsonDocument
        {
            { "externalId", new BsonBinaryData(externalId, GuidRepresentation.Standard) },
            { "ownerTrainerId", new BsonBinaryData(ownerId, GuidRepresentation.Standard) },
            { "name", name },
            { "defaultExercises", new BsonArray() },
            { "createdAt", DateTime.UtcNow },
            { "updatedAt", DateTime.UtcNow },
            { "version", 1 },
        }, cancellationToken: Ct);
        return externalId;
    }

    private static async Task<List<string>> ListNamesAsync(HttpClient http, string query)
    {
        var response = await http.GetAsync($"/training/workout-templates?{query}", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ReadAsync(response);
        return body.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("name").GetString()!).Order().ToList();
    }

    [Fact]
    public async Task List_OwnerTabs_ShowOwnAndOthersPublicButNeverOthersPrivateOrLegacy()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";

        await CreateAsync(me.Http, Body($"{token} mine private", "Private"));
        await CreateAsync(me.Http, Body($"{token} mine public", "Public"));
        await CreateAsync(other.Http, Body($"{token} other private", "Private"));
        await CreateAsync(other.Http, Body($"{token} other public", "Public"));
        await InsertLegacyWorkoutAsync(other.UserId, $"{token} other legacy");

        (await ListNamesAsync(me.Http, $"q={token}")).Should()
            .Equal($"{token} mine private", $"{token} mine public", $"{token} other public");
        (await ListNamesAsync(me.Http, $"q={token}&owner=Mine")).Should()
            .Equal($"{token} mine private", $"{token} mine public");
        (await ListNamesAsync(me.Http, $"q={token}&owner=Public")).Should()
            .Equal($"{token} other public");
    }

    [Fact]
    public async Task List_Items_CarryCardFieldsOwnerNameAndOnlyCallersTags()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exerciseId = await InsertExerciseAsync(MuscleGroup.Chest, ExerciseEquipment.Barbell);
        var token = $"wt{Guid.NewGuid():N}";

        var ownId = await CreateAsync(me.Http, Body($"{token} own", "Private", exerciseId, "EMOM"));
        var othersId = await CreateAsync(other.Http, Body($"{token} theirs", "Public", exerciseId));
        var myTag = await CreateTagAsync(me.Http, $"mine{token}");
        var theirTag = await CreateTagAsync(other.Http, $"theirs{token}");
        (await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{ownId}/tags", new { TagIds = new[] { myTag } }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await other.Http.PutAsJsonAsync($"/trainer/workout-templates/{othersId}/tags", new { TagIds = new[] { theirTag } }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var response = await me.Http.GetAsync($"/training/workout-templates?q={token}", Ct);
        var items = (await ReadAsync(response)).GetProperty("items").EnumerateArray()
            .ToDictionary(i => i.GetProperty("name").GetString()!);

        var own = items[$"{token} own"];
        own.GetProperty("isOwn").GetBoolean().Should().BeTrue();
        own.GetProperty("ownerName").ValueKind.Should().Be(JsonValueKind.Null);
        own.GetProperty("format").GetString().Should().Be("EMOM");
        own.GetProperty("formatConfig").GetProperty("totalRounds").GetInt32().Should().Be(10);
        own.GetProperty("exerciseCount").GetInt32().Should().Be(1);
        own.GetProperty("totalSetCount").GetInt32().Should().Be(2);
        own.GetProperty("bodyParts").EnumerateArray().Select(p => p.GetString()).Should().Equal("Chest");
        own.GetProperty("equipment").EnumerateArray().Select(p => p.GetString()).Should().Equal("Barbell");
        own.GetProperty("tags").EnumerateArray().Select(t => t.GetProperty("tagId").GetGuid()).Should().Equal(myTag);

        var theirs = items[$"{token} theirs"];
        theirs.GetProperty("isOwn").GetBoolean().Should().BeFalse();
        theirs.GetProperty("ownerName").GetString().Should().NotBeNullOrWhiteSpace();
        theirs.GetProperty("format").GetString().Should().Be("Standard");
        theirs.GetProperty("tags").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task List_Filters_NarrowInTheDatabaseSoCountAndPagingAreExact()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";
        var chest = await InsertExerciseAsync(MuscleGroup.Chest, ExerciseEquipment.Barbell);
        var legs = await InsertExerciseAsync(MuscleGroup.Quadriceps, ExerciseEquipment.Dumbbells);

        var chestWorkout = await CreateAsync(me.Http, Body($"{token} chest", "Private", chest));
        await CreateAsync(me.Http, Body($"{token} legs", "Private", legs, "EMOM"));
        await CreateAsync(me.Http, Body($"{token} empty", "Private"));
        var tag = await CreateTagAsync(me.Http, $"push{token}");
        await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{chestWorkout}/tags", new { TagIds = new[] { tag } }, Ct);

        (await ListNamesAsync(me.Http, $"q={token}&bodyPart=Chest")).Should().Equal($"{token} chest");
        (await ListNamesAsync(me.Http, $"q={token}&equipment=Dumbbells")).Should().Equal($"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&bodyPart=Chest&equipment=Dumbbells")).Should().BeEmpty();
        (await ListNamesAsync(me.Http, $"q={token}&format=EMOM")).Should().Equal($"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&format=Standard")).Should().Equal($"{token} chest", $"{token} empty");

        // Several values: OR within a filter, AND across filters, Standard also matches no format.
        (await ListNamesAsync(me.Http, $"q={token}&bodyPart=Chest&bodyPart=Quadriceps")).Should()
            .Equal($"{token} chest", $"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&equipment=Barbell&equipment=Dumbbells")).Should()
            .Equal($"{token} chest", $"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&format=EMOM&format=Standard")).Should()
            .Equal($"{token} chest", $"{token} empty", $"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&bodyPart=Chest&bodyPart=Quadriceps&format=EMOM")).Should()
            .Equal($"{token} legs");
        (await ListNamesAsync(me.Http, $"q={token}&tagIds={tag}")).Should().Equal($"{token} chest");
        (await ListNamesAsync(me.Http, $"q={token}&tagIds={Guid.NewGuid()}")).Should().BeEmpty();

        var paged = await me.Http.GetAsync($"/training/workout-templates?q={token}&pageSize=1&page=2", Ct);
        paged.Headers.GetValues("X-Total-Count").Single().Should().Be("3");
        (await ReadAsync(paged)).GetProperty("items").GetArrayLength().Should().Be(1);
    }

    [Theory]
    [InlineData("page=0")]
    [InlineData("pageSize=201")]
    [InlineData("owner=Nope")]
    [InlineData("format=Nope")]
    [InlineData("bodyPart=Nope")]
    [InlineData("equipment=Nope")]
    [InlineData("format=Standard&format=AMRAP&format=EMOM&format=Tabata&format=ForTime&format=Standard")]
    public async Task List_InvalidParameter_Returns400(string query)
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);

        (await me.Http.GetAsync($"/training/workout-templates?{query}", Ct)).StatusCode
            .Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Get_VisibilityMatrix_OnlyOwnAndOthersPublicAreReadable()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";
        var ownPrivate = await CreateAsync(me.Http, Body($"{token} a", "Private"));
        var ownPublic = await CreateAsync(me.Http, Body($"{token} b", "Public"));
        var otherPrivate = await CreateAsync(other.Http, Body($"{token} c", "Private"));
        var otherPublic = await CreateAsync(other.Http, Body($"{token} d", "Public"));
        var otherLegacy = await InsertLegacyWorkoutAsync(other.UserId, $"{token} e");

        var own = await ReadAsync(await me.Http.GetAsync($"/training/workout-templates/{ownPrivate}", Ct));
        own.GetProperty("isOwn").GetBoolean().Should().BeTrue();
        own.GetProperty("visibility").GetString().Should().Be("Private");
        (await me.Http.GetAsync($"/training/workout-templates/{ownPublic}", Ct)).StatusCode.Should().Be(HttpStatusCode.OK);

        var publicOfOther = await ReadAsync(await me.Http.GetAsync($"/training/workout-templates/{otherPublic}", Ct));
        publicOfOther.GetProperty("isOwn").GetBoolean().Should().BeFalse();

        // Another coach's private and legacy (no visibility field) workouts look exactly like a missing one.
        var missing = await me.Http.GetAsync($"/training/workout-templates/{Guid.NewGuid()}", Ct);
        missing.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var missingBody = await ReadAsync(missing);
        foreach (var hidden in new[] { otherPrivate, otherLegacy })
        {
            var response = await me.Http.GetAsync($"/training/workout-templates/{hidden}", Ct);
            response.StatusCode.Should().Be(HttpStatusCode.NotFound);
            var body = await ReadAsync(response);
            body.GetProperty("errorCode").GetString().Should().Be(missingBody.GetProperty("errorCode").GetString());
            body.EnumerateObject().Select(p => p.Name).Should()
                .BeEquivalentTo(missingBody.EnumerateObject().Select(p => p.Name));
        }
    }

    [Fact]
    public async Task Update_VisibilityMatrix_OnlyTheOwnerMayWrite()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";
        var ownId = await CreateAsync(me.Http, Body($"{token} own", "Private"));
        var otherPrivate = await CreateAsync(other.Http, Body($"{token} p", "Private"));
        var otherPublic = await CreateAsync(other.Http, Body($"{token} q", "Public"));
        var otherLegacy = await InsertLegacyWorkoutAsync(other.UserId, $"{token} r");

        var publicDenied = await me.Http.PutAsJsonAsync($"/training/workout-templates/{otherPublic}", UpdateBody("Hijack", 1), Ct);
        publicDenied.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await ErrorCodeAsync(publicDenied)).Should().Be(ErrorCodes.WorkoutTemplateNotOwned);

        foreach (var hidden in new[] { otherPrivate, otherLegacy })
        {
            var denied = await me.Http.PutAsJsonAsync($"/training/workout-templates/{hidden}", UpdateBody("Hijack", 1), Ct);
            denied.StatusCode.Should().Be(HttpStatusCode.NotFound);
            (await ErrorCodeAsync(denied)).Should().Be(ErrorCodes.WorkoutTemplateNotFound);
        }

        var stale = await me.Http.PutAsJsonAsync($"/training/workout-templates/{ownId}", UpdateBody("Stale", 7), Ct);
        stale.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ErrorCodeAsync(stale)).Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);

        var updated = await me.Http.PutAsJsonAsync($"/training/workout-templates/{ownId}", UpdateBody("Renamed", 1, "Public"), Ct);
        updated.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ReadAsync(updated);
        body.GetProperty("visibility").GetString().Should().Be("Public");
        body.GetProperty("version").GetInt32().Should().Be(2);

        // An update that omits visibility keeps the current one.
        var kept = await ReadAsync(await me.Http.PutAsJsonAsync($"/training/workout-templates/{ownId}", UpdateBody("Renamed again", 2), Ct));
        kept.GetProperty("visibility").GetString().Should().Be("Public");
    }

    [Fact]
    public async Task Delete_VisibilityMatrix_OnlyTheOwnerMayDeleteWithTheCurrentVersion()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";
        var ownId = await CreateAsync(me.Http, Body($"{token} own", "Private"));
        var otherPrivate = await CreateAsync(other.Http, Body($"{token} p", "Private"));
        var otherPublic = await CreateAsync(other.Http, Body($"{token} q", "Public"));
        var otherLegacy = await InsertLegacyWorkoutAsync(other.UserId, $"{token} r");

        (await me.Http.DeleteAsync($"/training/workout-templates/{ownId}", Ct)).StatusCode
            .Should().Be(HttpStatusCode.BadRequest);

        var publicDenied = await me.Http.DeleteAsync($"/training/workout-templates/{otherPublic}?version=1", Ct);
        publicDenied.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await ErrorCodeAsync(publicDenied)).Should().Be(ErrorCodes.WorkoutTemplateNotOwned);

        foreach (var hidden in new[] { otherPrivate, otherLegacy })
        {
            (await me.Http.DeleteAsync($"/training/workout-templates/{hidden}?version=1", Ct)).StatusCode
                .Should().Be(HttpStatusCode.NotFound);
        }

        var stale = await me.Http.DeleteAsync($"/training/workout-templates/{ownId}?version=9", Ct);
        stale.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ErrorCodeAsync(stale)).Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);

        var tag = await CreateTagAsync(me.Http, $"gone{token}");
        await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{ownId}/tags", new { TagIds = new[] { tag } }, Ct);

        (await me.Http.DeleteAsync($"/training/workout-templates/{ownId}?version=1", Ct)).StatusCode
            .Should().Be(HttpStatusCode.NoContent);
        (await me.Http.GetAsync($"/training/workout-templates/{ownId}", Ct)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Mongo.WorkoutTagAssignments.CountDocumentsAsync(a => a.WorkoutExternalId == ownId, cancellationToken: Ct))
            .Should().Be(0);

        // The other coach's workouts survived every refused attempt.
        (await other.Http.GetAsync($"/training/workout-templates/{otherPublic}", Ct)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AdminOnlyCaller_IsRefusedOnListAndGet()
    {
        var admin = await TestActors.Admin(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var publicId = await CreateAsync(coach.Http, Body($"wt{Guid.NewGuid():N}", "Public"));

        (await admin.Http.GetAsync("/training/workout-templates", Ct)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await admin.Http.GetAsync($"/training/workout-templates/{publicId}", Ct)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ReplaceTags_ReadableWorkoutsOnly_AndOnlyOwnTags()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var token = $"wt{Guid.NewGuid():N}";
        var otherPrivate = await CreateAsync(other.Http, Body($"{token} p", "Private"));
        var otherPublic = await CreateAsync(other.Http, Body($"{token} q", "Public"));
        var myTag = await CreateTagAsync(me.Http, $"mine{token}");
        var theirTag = await CreateTagAsync(other.Http, $"theirs{token}");

        var onPrivate = await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{otherPrivate}/tags", new { TagIds = new[] { myTag } }, Ct);
        onPrivate.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await ErrorCodeAsync(onPrivate)).Should().Be(ErrorCodes.WorkoutTemplateNotFound);

        var foreignTag = await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{otherPublic}/tags", new { TagIds = new[] { theirTag } }, Ct);
        foreignTag.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await ErrorCodeAsync(foreignTag)).Should().Be(ErrorCodes.FoodTagNotFound);

        var ok = await me.Http.PutAsJsonAsync($"/trainer/workout-templates/{otherPublic}/tags", new { TagIds = new[] { myTag } }, Ct);
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadAsync(ok)).GetProperty("tags").EnumerateArray().Select(t => t.GetProperty("tagId").GetGuid())
            .Should().Equal(myTag);

        // Deleting the tag pulls it out of the workout assignment.
        (await me.Http.DeleteAsync($"/trainer/food-tags/{myTag}", Ct)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var stored = await Mongo.WorkoutTagAssignments
            .Find(a => a.OwnerUserId == me.UserId && a.WorkoutExternalId == otherPublic)
            .SingleAsync(Ct);
        stored.TagIds.Should().BeEmpty();
    }

    private async Task<Guid> InsertExerciseAsync(MuscleGroup muscle, ExerciseEquipment equipment)
    {
        var externalId = Guid.NewGuid();
        await Mongo.Exercises.InsertOneAsync(new Exercise
        {
            ExternalId = externalId,
            Name = $"Workout test exercise {externalId:N}",
            MainMuscles = [muscle],
            Equipment = [equipment],
            DateCreated = DateTime.UtcNow,
        }, cancellationToken: Ct);
        return externalId;
    }

    private static async Task<Guid> CreateTagAsync(HttpClient http, string name)
    {
        var response = await http.PostAsJsonAsync("/trainer/food-tags", new { Name = name, ColorHex = "#3b82f6" }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await ReadAsync(response)).GetProperty("tagId").GetGuid();
    }
}
