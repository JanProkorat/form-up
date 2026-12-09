using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Real-Mongo checks for what a coach can do with the exercise copies their workouts hold: read
/// them, save one as their own exercise, dismiss the attention flags, and clear them by editing.
/// </summary>
[Collection(TestCollection.Name)]
public class WorkoutExerciseCopyIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<WorkoutTemplate> LoadWorkoutAsync(Guid id) =>
        Mongo.WorkoutTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private sealed record Scenario(Actor Owner, Actor Coach, Guid Original, Guid WorkoutId, Guid CopyId);

    // The owner shares an exercise, the coach uses it in a workout, then the owner makes it private.
    private async Task<Scenario> CopiedScenarioAsync(string coachWorkoutVisibility = "Private")
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Copied press", Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, coachWorkoutVisibility, [WorkoutFixtures.Row(shared, "Copied press", 1)], Ct);

        (await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Copied press"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var copyId = (await LoadWorkoutAsync(workoutId)).ExerciseCopies.Single().CopyId;

        // The copy step makes the workout Private; a Public workout holding a copy only exists as
        // legacy data, which is what the owner-only and denial checks below need.
        if (coachWorkoutVisibility == "Public")
        {
            await Mongo.WorkoutTemplates.UpdateOneAsync(
                t => t.ExternalId == workoutId,
                Builders<WorkoutTemplate>.Update.Set(t => t.Visibility, LibraryVisibility.Public),
                cancellationToken: Ct);
        }

        return new Scenario(owner, coach, shared, workoutId, copyId);
    }

    [Fact]
    public async Task Detail_ShowsCopiesAndAttentionToTheOwnerOnly()
    {
        var scenario = await CopiedScenarioAsync("Public");
        var stranger = await TestActors.Trainer(factory).CreateAsync(Ct);

        var own = await scenario.Coach.Http.GetFromJsonAsync<JsonElement>(
            $"/training/workout-templates/{scenario.WorkoutId}", Ct);
        own.GetProperty("exerciseCopies").EnumerateArray().Single().GetProperty("copyId").GetGuid()
            .Should().Be(scenario.CopyId);
        own.GetProperty("attention").EnumerateArray().First().GetProperty("reason").GetString()
            .Should().Be("ExerciseCopied");

        var viewed = await stranger.Http.GetFromJsonAsync<JsonElement>(
            $"/training/workout-templates/{scenario.WorkoutId}", Ct);
        viewed.GetProperty("exerciseCopies").GetArrayLength().Should().Be(0);
        viewed.GetProperty("attention").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task List_FlagsNeedsAttentionForTheOwnerAndFiltersByCopyMuscle()
    {
        var scenario = await CopiedScenarioAsync();

        var page = await scenario.Coach.Http.GetFromJsonAsync<JsonElement>(
            "/training/workout-templates?owner=Mine&bodyPart=Chest&pageSize=100", Ct);

        var item = page.GetProperty("items").EnumerateArray()
            .Single(i => i.GetProperty("templateId").GetGuid() == scenario.WorkoutId);
        item.GetProperty("needsAttention").GetBoolean().Should().BeTrue();
        item.GetProperty("bodyParts").EnumerateArray().Select(p => p.GetString()).Should().Contain("Chest");
    }

    [Fact]
    public async Task Save_CreatesOwnMineExercise_RelinksWorkoutsAndRemovesCopyAndNote()
    {
        var scenario = await CopiedScenarioAsync();
        var (secondWorkoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            scenario.Coach.Http, "Private", [WorkoutFixtures.Row(scenario.Original, "Copied press", 1)], Ct);
        // The second workout was created after the exercise became private, so it holds the original id;
        // give it the same copy the way the copy step would have.
        await Mongo.WorkoutTemplates.UpdateOneAsync(
            t => t.ExternalId == secondWorkoutId,
            Builders<WorkoutTemplate>.Update
                .Set("defaultExercises.0.exerciseExternalId", scenario.CopyId)
                .Push(t => t.ExerciseCopies, (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Single()),
            cancellationToken: Ct);
        var versionBefore = (await LoadWorkoutAsync(scenario.WorkoutId)).Version;

        var response = await scenario.Coach.Http.PostAsJsonAsync(
            $"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        var newExerciseId = json.GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        json.GetProperty("workoutIds").EnumerateArray().Select(w => w.GetGuid())
            .Should().BeEquivalentTo([scenario.WorkoutId, secondWorkoutId]);

        var exercise = await Mongo.Exercises.Find(e => e.ExternalId == newExerciseId).SingleAsync(Ct);
        exercise.TrainerId.Should().Be(scenario.Coach.UserId);
        exercise.Visibility.Should().Be(ExerciseVisibility.Mine);
        exercise.Name.Should().Be("Copied press");
        exercise.MainMuscles.Should().Equal(MuscleGroup.Chest);

        foreach (var id in new[] { scenario.WorkoutId, secondWorkoutId })
        {
            var stored = await LoadWorkoutAsync(id);
            stored.DefaultExercises.Single().ExerciseExternalId.Should().Be(newExerciseId);
            stored.ExerciseCopies.Should().BeEmpty();
            stored.Attention.Should().BeEmpty();
        }

        (await LoadWorkoutAsync(scenario.WorkoutId)).Version.Should().Be(versionBefore + 1);
    }

    [Fact]
    public async Task Save_RepeatedAfterTheCopyWasSaved_Returns404AndCreatesNoSecondExercise()
    {
        var scenario = await CopiedScenarioAsync();
        (await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var before = await Mongo.Exercises.CountDocumentsAsync(
            e => e.TrainerId == scenario.Coach.UserId, cancellationToken: Ct);

        var again = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);

        again.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Mongo.Exercises.CountDocumentsAsync(e => e.TrainerId == scenario.Coach.UserId, cancellationToken: Ct))
            .Should().Be(before);
    }

    // Makes a session of the trainer hold the copy, the state a retry finds after a first save was cut short.
    private async Task HoldCopyInSessionAsync(Guid ownerId, WorkoutExerciseCopy copy)
    {
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, ownerId, LibraryVisibility.Private, blockExerciseIds: [copy.CopyId], ct: Ct);
        await Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == session.ExternalId,
            Builders<SessionTemplate>.Update
                .Set(t => t.ExerciseCopies, [copy])
                .Set(t => t.Attention, [new SessionAttentionNote { Reason = SessionAttentionReason.ExerciseCopied, CopyId = copy.CopyId }]),
            cancellationToken: Ct);
    }

    [Fact]
    public async Task Save_RetriedWhileASessionStillHoldsTheCopy_ReusesTheExerciseAndRelinksTheSession()
    {
        var scenario = await CopiedScenarioAsync();
        var copy = (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Single();
        var first = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);
        first.StatusCode.Should().Be(HttpStatusCode.OK);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>(Ct))
            .GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        await HoldCopyInSessionAsync(scenario.Coach.UserId, copy);

        var retry = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);

        retry.StatusCode.Should().Be(HttpStatusCode.OK);
        var json = await retry.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("exercise").GetProperty("exerciseId").GetGuid().Should().Be(firstId);
        var sessionId = json.GetProperty("sessionIds").EnumerateArray().Single().GetGuid();
        var session = await Mongo.SessionTemplates.Find(t => t.ExternalId == sessionId).SingleAsync(Ct);
        session.ExerciseCopies.Should().BeEmpty();
        session.Workouts.Single().Exercises.Single().ExerciseExternalId.Should().Be(firstId);
        (await Mongo.Exercises.CountDocumentsAsync(
            e => e.TrainerId == scenario.Coach.UserId && e.Name == "Copied press", cancellationToken: Ct))
            .Should().Be(1);
    }

    [Fact]
    public async Task Save_RetriedAfterTheReusedExerciseWasDeleted_CreatesAFreshExercise()
    {
        var scenario = await CopiedScenarioAsync();
        var copy = (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Single();
        var first = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>(Ct))
            .GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        await Mongo.Exercises.UpdateOneAsync(
            e => e.ExternalId == firstId, Builders<Exercise>.Update.Set(e => e.IsActive, false), cancellationToken: Ct);
        await HoldCopyInSessionAsync(scenario.Coach.UserId, copy);

        var retry = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);

        retry.StatusCode.Should().Be(HttpStatusCode.OK);
        (await retry.Content.ReadFromJsonAsync<JsonElement>(Ct))
            .GetProperty("exercise").GetProperty("exerciseId").GetGuid().Should().NotBe(firstId);
    }

    [Fact]
    public async Task Save_SameCopyIdHeldByTwoCoaches_CreatesOneExercisePerCoach()
    {
        var scenario = await CopiedScenarioAsync();
        var copy = (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Single();
        var second = await TestActors.Trainer(factory).CreateAsync(Ct);
        await HoldCopyInSessionAsync(second.UserId, copy);

        var a = await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);
        var b = await second.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct);

        a.StatusCode.Should().Be(HttpStatusCode.OK);
        b.StatusCode.Should().Be(HttpStatusCode.OK);
        var idA = (await a.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        var idB = (await b.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        idA.Should().NotBe(idB);
        (await Mongo.Exercises.Find(e => e.ExternalId == idB).SingleAsync(Ct)).TrainerId.Should().Be(second.UserId);
    }

    [Fact]
    public async Task Save_UnknownCopyOrAnotherCoachsCopy_Returns404()
    {
        var scenario = await CopiedScenarioAsync();

        (await scenario.Coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{Guid.NewGuid()}/save", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await scenario.Owner.Http.PostAsJsonAsync($"/exercises/workout-copies/{scenario.CopyId}/save", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Should().ContainSingle();
    }

    [Fact]
    public async Task Dismiss_ClearsFlagsWithoutBumpingVersion_AndKeepsTheCopy()
    {
        var scenario = await CopiedScenarioAsync();
        var before = await LoadWorkoutAsync(scenario.WorkoutId);

        var response = await scenario.Coach.Http.PostAsJsonAsync(
            $"/training/workout-templates/{scenario.WorkoutId}/attention/dismiss", new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var after = await LoadWorkoutAsync(scenario.WorkoutId);
        after.Attention.Should().BeEmpty();
        after.Version.Should().Be(before.Version);
        after.ExerciseCopies.Should().ContainSingle();
    }

    [Fact]
    public async Task Dismiss_OnAnotherCoachsWorkout_Returns404ForPrivateAnd403ForPublic()
    {
        var privateScenario = await CopiedScenarioAsync("Private");
        var publicScenario = await CopiedScenarioAsync("Public");
        var stranger = await TestActors.Trainer(factory).CreateAsync(Ct);

        (await stranger.Http.PostAsJsonAsync(
            $"/training/workout-templates/{privateScenario.WorkoutId}/attention/dismiss", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await stranger.Http.PostAsJsonAsync(
            $"/training/workout-templates/{publicScenario.WorkoutId}/attention/dismiss", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await stranger.Http.PostAsJsonAsync(
            $"/training/workout-templates/{Guid.NewGuid()}/attention/dismiss", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await LoadWorkoutAsync(publicScenario.WorkoutId)).Attention.Should().NotBeEmpty();
    }

    [Fact]
    public async Task OwnerSave_ClearsFlagsAndDropsCopiesNoRowUsesAnyMore()
    {
        var scenario = await CopiedScenarioAsync();
        var workout = await LoadWorkoutAsync(scenario.WorkoutId);

        var kept = await scenario.Coach.Http.PutAsJsonAsync($"/training/workout-templates/{scenario.WorkoutId}", new
        {
            Name = "Edited",
            workout.Version,
            DefaultExercises = new[] { WorkoutFixtures.Row(scenario.CopyId, "Copied press", 1) },
        }, Ct);

        kept.StatusCode.Should().Be(HttpStatusCode.OK);
        var afterKeep = await LoadWorkoutAsync(scenario.WorkoutId);
        afterKeep.Attention.Should().BeEmpty();
        afterKeep.ExerciseCopies.Should().ContainSingle();

        var removed = await scenario.Coach.Http.PutAsJsonAsync($"/training/workout-templates/{scenario.WorkoutId}", new
        {
            Name = "Edited again",
            afterKeep.Version,
            DefaultExercises = Array.Empty<object>(),
        }, Ct);

        removed.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadWorkoutAsync(scenario.WorkoutId)).ExerciseCopies.Should().BeEmpty();
    }
}
