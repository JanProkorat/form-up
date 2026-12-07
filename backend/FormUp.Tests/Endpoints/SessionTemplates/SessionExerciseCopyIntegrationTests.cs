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
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for the exercise copies a session keeps: saving a copy as an exercise, the
/// session save paths (keep, prune, pull in, Public guard, stale version) and copying a session.
/// </summary>
[Collection(TestCollection.Name)]
public class SessionExerciseCopyIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<SessionTemplate> LoadSessionAsync(Guid id) =>
        Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private static WorkoutExerciseCopy NewCopy(string name = "Copied press") => new()
    {
        CopyId = Guid.NewGuid(),
        Name = name,
        MainMuscles = [MuscleGroup.Chest],
    };

    private Task AttachCopiesAsync(Guid sessionId, params WorkoutExerciseCopy[] copies) =>
        Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == sessionId,
            Builders<SessionTemplate>.Update
                .Set(t => t.ExerciseCopies, copies.ToList())
                .Set(t => t.Attention, [new SessionAttentionNote { Reason = SessionAttentionReason.ExerciseCopied, CopyId = copies[0].CopyId }]),
            cancellationToken: Ct);

    private static object PutBody(SessionTemplate stored, string visibility, int version) => new
    {
        stored.Name,
        Difficulty = "Beginner",
        Visibility = visibility,
        Format = "Standard",
        stored.Workouts,
        stored.StandaloneExercises,
        WorkoutSources = Array.Empty<object>(),
        Version = version,
    };

    [Fact]
    public async Task SaveCopy_RelinksTheCallersWorkoutsAndSessions_AndDropsTheCopyAndItsNote()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], standaloneExerciseIds: [shared], ct: Ct);
        var otherCoachSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, owner.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], ct: Ct);
        (await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var copyId = (await LoadSessionAsync(session.ExternalId)).ExerciseCopies.Single().CopyId;

        var response = await coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{copyId}/save", new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        var newExerciseId = json.GetProperty("exercise").GetProperty("exerciseId").GetGuid();
        json.GetProperty("workoutIds").EnumerateArray().Select(id => id.GetGuid()).Should().Equal(workoutId);
        json.GetProperty("sessionIds").EnumerateArray().Select(id => id.GetGuid()).Should().Equal(session.ExternalId);

        var stored = await LoadSessionAsync(session.ExternalId);
        stored.ExerciseCopies.Should().BeEmpty();
        stored.Attention.Should().BeEmpty();
        stored.Workouts.Single().Exercises.Single().ExerciseExternalId.Should().Be(newExerciseId);
        stored.StandaloneExercises.Single().ExerciseExternalId.Should().Be(newExerciseId);
        stored.Version.Should().Be(3);
        (await LoadSessionAsync(otherCoachSession.ExternalId)).Version.Should().Be(1);

        (await coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{copyId}/save", new { }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Put_KeepsCopiesARowStillUses_DropsTheRest_AndClearsTheNotes()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var used = NewCopy();
        var unused = NewCopy("Unused");
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [used.CopyId], ct: Ct);
        await AttachCopiesAsync(session.ExternalId, used, unused);
        var stored = await LoadSessionAsync(session.ExternalId);

        var response = await me.Http.PutAsJsonAsync(
            $"/training/session-templates/{session.ExternalId}", PutBody(stored, "Private", stored.Version), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var saved = await LoadSessionAsync(session.ExternalId);
        saved.ExerciseCopies.Select(copy => copy.CopyId).Should().Equal(used.CopyId);
        saved.Attention.Should().BeEmpty();
    }

    [Fact]
    public async Task PutPublic_WithTheSessionsOwnCopy_Returns409NamingTheCopy()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var copy = NewCopy("Secret copy name");
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [copy.CopyId], ct: Ct);
        await AttachCopiesAsync(session.ExternalId, copy);
        var stored = await LoadSessionAsync(session.ExternalId);

        var response = await me.Http.PutAsJsonAsync(
            $"/training/session-templates/{session.ExternalId}", PutBody(stored, "Public", stored.Version), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.SessionTemplateHasPrivateContent);
        json.GetProperty("privateExercises").EnumerateArray().Single().GetProperty("name").GetString()
            .Should().Be("Secret copy name");
        (await LoadSessionAsync(session.ExternalId)).Visibility.Should().Be(LibraryVisibility.Private);
    }

    [Fact]
    public async Task Put_WithACopyHeldByTheCallersOwnWorkout_PullsItInAndRefusesPublic()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        (await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var copyId = (await Mongo.WorkoutTemplates.Find(t => t.ExternalId == workoutId).SingleAsync(Ct))
            .ExerciseCopies.Single().CopyId;
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Private, blockExerciseIds: [copyId], ct: Ct);
        var stored = await LoadSessionAsync(session.ExternalId);

        var refused = await coach.Http.PutAsJsonAsync(
            $"/training/session-templates/{session.ExternalId}", PutBody(stored, "Public", stored.Version), Ct);
        var kept = await coach.Http.PutAsJsonAsync(
            $"/training/session-templates/{session.ExternalId}", PutBody(stored, "Private", stored.Version), Ct);

        refused.StatusCode.Should().Be(HttpStatusCode.Conflict);
        kept.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadSessionAsync(session.ExternalId)).ExerciseCopies.Should().ContainSingle()
            .Which.CopyId.Should().Be(copyId);
    }

    [Fact]
    public async Task Put_WithAStaleVersionAfterTheCopierRewrote_Returns409()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], ct: Ct);
        var staleVersion = session.Version;
        (await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var response = await coach.Http.PutAsJsonAsync(
            $"/training/session-templates/{session.ExternalId}", PutBody(session, "Private", staleVersion), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.SessionTemplateVersionConflict);
    }

    [Fact]
    public async Task Copy_CarriesTheExerciseCopiesButNotTheNotes()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var copy = NewCopy();
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [copy.CopyId], ct: Ct);
        await AttachCopiesAsync(session.ExternalId, copy);

        var response = await me.Http.PostAsJsonAsync($"/training/session-templates/{session.ExternalId}/copy", new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var newId = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("templateId").GetGuid();
        var stored = await LoadSessionAsync(newId);
        stored.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copy.CopyId);
        stored.Attention.Should().BeEmpty();
    }
}
