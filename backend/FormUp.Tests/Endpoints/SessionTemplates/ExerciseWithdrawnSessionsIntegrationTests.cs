using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for what happens to session templates when an exercise is made private or
/// deleted: the owner's choice for their own sessions, and the copies other coaches' sessions keep.
/// The mocked collection ignores filters, so ownership and visibility are proven here.
/// </summary>
[Collection(TestCollection.Name)]
public class ExerciseWithdrawnSessionsIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<SessionTemplate> LoadSessionAsync(Guid id) =>
        Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private async Task<List<FormUp.Application.Domain.Entities.Notification>> NotificationsAsync(
        Guid userId, NotificationType type)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId && n.Type == type)
            .ToListAsync(Ct);
    }

    private static string DeleteUrl(Guid exerciseId, int version, string? resolution = null) =>
        $"/exercises/{exerciseId}?version={version}" + (resolution is null ? "" : $"&publicWorkoutResolution={resolution}");

    [Fact]
    public async Task MakePrivate_OwnPublicSessionOnly_Returns409NamingOnlyOwnSessions()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);
        var ownPrivate = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, standaloneExerciseIds: [shared], ct: Ct);
        var others = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);

        var response = await me.Http.PutAsJsonAsync($"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.ExerciseUsedInPublicWorkout);
        json.GetProperty("publicWorkouts").GetArrayLength().Should().Be(0);
        var listed = json.GetProperty("publicSessions").EnumerateArray()
            .Select(s => (s.GetProperty("sessionId").GetGuid(), s.GetProperty("name").GetString())).ToList();
        listed.Should().Equal((own.ExternalId, own.Name));
        json.ToString().Should().NotContain(others.Name).And.NotContain(ownPrivate.Name);
        (await LoadSessionAsync(own.ExternalId)).Version.Should().Be(1);
        (await LoadSessionAsync(others.ExternalId)).ExerciseCopies.Should().BeEmpty();
    }

    [Fact]
    public async Task Delete_OwnPrivateSessionOnly_Returns409ListingSessionsWithVisibility()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.ExerciseUsedInWorkouts);
        json.GetProperty("workouts").GetArrayLength().Should().Be(0);
        var session = json.GetProperty("sessions").EnumerateArray().Should().ContainSingle().Subject;
        session.GetProperty("sessionId").GetGuid().Should().Be(own.ExternalId);
        session.GetProperty("isPublic").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task MakeWorkoutsPrivate_FlipsOwnPublicSessionsAndFlagsThem()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", "Bench press", Ct);
        var publicSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);
        var privateSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "MakeWorkoutsPrivate", "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var flipped = await LoadSessionAsync(publicSession.ExternalId);
        flipped.Visibility.Should().Be(LibraryVisibility.Private);
        flipped.Version.Should().Be(2);
        flipped.Workouts.Single().Exercises.Single().ExerciseExternalId.Should().Be(shared);
        flipped.Attention.Should().ContainSingle(note => note.Reason == SessionAttentionReason.MadePrivate);
        (await LoadSessionAsync(privateSession.ExternalId)).Version.Should().Be(1);
    }

    [Fact]
    public async Task RemoveFromWorkouts_DropsRowsFromBlocksAndStandalone_AndKeepsUnchangedLinksUnchanged()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keep = Guid.NewGuid();
        var sourceId = Guid.NewGuid();
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public,
            blockExerciseIds: [shared, keep], standaloneExerciseIds: [shared, keep], sourceWorkoutId: sourceId, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadSessionAsync(session.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Public);
        stored.Version.Should().Be(2);
        stored.Workouts.Single().Exercises.Select(e => e.ExerciseExternalId).Should().Equal(keep);
        stored.StandaloneExercises.Select(e => e.ExerciseExternalId).Should().Equal(keep);
        stored.Attention.Should().ContainSingle(note => note.Reason == SessionAttentionReason.ExerciseRemoved);
        var link = stored.WorkoutSources.Single();
        link.IsChanged.Should().BeFalse();
        link.SourceContentHash.Should().Be(SessionWorkoutContentHash.ForBlock(stored.Workouts.Single()));
    }

    [Fact]
    public async Task RemoveFromWorkouts_RecomputesTheStoredMinutes_AndKeepsTheCoachOverride()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keep = Guid.NewGuid();
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public,
            blockExerciseIds: [shared], standaloneExerciseIds: [keep], ct: Ct);

        // Block row = 2 min, standalone row = 3 min, so the stored value is 5 until the row goes.
        session.Workouts[0].Exercises[0].Sets = [new ExerciseSet { DurationSeconds = 120, RestSeconds = 0 }];
        session.StandaloneExercises[0].Sets = [new ExerciseSet { DurationSeconds = 180, RestSeconds = 0 }];
        session.ComputedDurationMinutes = 5;
        session.EstimatedDurationMinutes = 45;
        await Mongo.SessionTemplates.ReplaceOneAsync(
            t => t.ExternalId == session.ExternalId, session, cancellationToken: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadSessionAsync(session.ExternalId);
        stored.Workouts.Single().Exercises.Should().BeEmpty();
        stored.ComputedDurationMinutes.Should().Be(3);
        stored.EstimatedDurationMinutes.Should().Be(45);
    }

    [Fact]
    public async Task MakePrivate_OtherCoaches_GetOneSharedCopyAcrossWorkoutsAndSessions_AndAreNotified()
    {
        var owner = await TestActors.Trainer(factory).WithName("Zuzana", "Ownerova").CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).WithLanguage("cs").CreateAsync(Ct);
        var sessionsOnly = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var other = Guid.NewGuid();
        var (bWorkout, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var bPublic = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coachB.UserId, LibraryVisibility.Public,
            blockExerciseIds: [shared, other], standaloneExerciseIds: [shared], sourceWorkoutId: Guid.NewGuid(), ct: Ct);
        var bPrivate = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coachB.UserId, LibraryVisibility.Private, standaloneExerciseIds: [shared], ct: Ct);
        var onlySessions = await WorkoutFixtures.InsertSessionAsync(
            Mongo, sessionsOnly.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);
        var ownersSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, owner.UserId, LibraryVisibility.Private, blockExerciseIds: [shared], ct: Ct);

        var response = await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var storedWorkout = await Mongo.WorkoutTemplates.Find(t => t.ExternalId == bWorkout).SingleAsync(Ct);
        var copyId = storedWorkout.ExerciseCopies.Should().ContainSingle().Subject.CopyId;

        var storedPublic = await LoadSessionAsync(bPublic.ExternalId);
        storedPublic.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copyId);
        storedPublic.Workouts.Single().Exercises.Select(e => e.ExerciseExternalId).Should().Equal(copyId, other);
        storedPublic.StandaloneExercises.Single().ExerciseExternalId.Should().Be(copyId);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Private);
        storedPublic.Version.Should().Be(2);
        storedPublic.Attention.Select(note => note.Reason).Should().Equal(
            SessionAttentionReason.ExerciseCopied, SessionAttentionReason.MadePrivate);
        storedPublic.Attention.First().CopyId.Should().Be(copyId);
        var link = storedPublic.WorkoutSources.Single();
        link.IsChanged.Should().BeFalse();
        link.SourceContentHash.Should().Be(SessionWorkoutContentHash.ForBlock(storedPublic.Workouts.Single()));

        var storedPrivate = await LoadSessionAsync(bPrivate.ExternalId);
        storedPrivate.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copyId);
        storedPrivate.Attention.Should().ContainSingle().Which.Reason.Should().Be(SessionAttentionReason.ExerciseCopied);

        var sessionsOnlyCopy = (await LoadSessionAsync(onlySessions.ExternalId)).ExerciseCopies.Should().ContainSingle().Subject;
        sessionsOnlyCopy.CopyId.Should().NotBe(copyId);

        var untouched = await LoadSessionAsync(ownersSession.ExternalId);
        untouched.Version.Should().Be(1);
        untouched.Workouts.Single().Exercises.Single().ExerciseExternalId.Should().Be(shared);

        var notification = (await NotificationsAsync(coachB.UserId, NotificationType.SessionExerciseCopied))
            .Should().ContainSingle().Subject;
        notification.Body.Should().Contain("soukromý").And.Contain(bPublic.Name).And.Contain(bPrivate.Name);
        notification.Body[notification.Body.IndexOf("zůstaly jen ve vaší knihovně", StringComparison.Ordinal)..]
            .Should().Contain(bPublic.Name).And.NotContain(bPrivate.Name);
        (await NotificationsAsync(sessionsOnly.UserId, NotificationType.SessionExerciseCopied)).Should().ContainSingle();
        (await NotificationsAsync(owner.UserId, NotificationType.SessionExerciseCopied)).Should().BeEmpty();
        $"{notification.Title} {notification.Body} {notification.Data}".Should().NotContain("Ownerova");
    }

    [Fact]
    public async Task Delete_OtherCoachesSessions_KeepACopyAndGetTheDeletedWording()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).WithLanguage("de").CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);

        var response = await owner.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var stored = await LoadSessionAsync(session.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.ExerciseCopies.Should().ContainSingle().Which.Name.Should().Be("Bench press");
        var notification = (await NotificationsAsync(coach.UserId, NotificationType.SessionExerciseCopied))
            .Should().ContainSingle().Subject;
        notification.Title.Should().Contain("gelöscht");
        notification.Body.Should().Contain("Einheiten").And.Contain(session.Name);
    }

    [Fact]
    public async Task Delete_MakeWorkoutsPrivate_KeepsOneCopyInOwnSessions()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1, "MakeWorkoutsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var workoutCopy = (await Mongo.WorkoutTemplates.Find(t => t.ExternalId == workoutId).SingleAsync(Ct))
            .ExerciseCopies.Should().ContainSingle().Subject;
        var stored = await LoadSessionAsync(session.ExternalId);
        stored.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(workoutCopy.CopyId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        (await NotificationsAsync(me.UserId, NotificationType.SessionExerciseCopied)).Should().BeEmpty();
    }

    [Fact]
    public async Task Delete_CatalogOwnedSessions_GetTheCopyButStayPublicAndSilent()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var catalog = await WorkoutFixtures.InsertSessionAsync(
            Mongo, SystemUsers.AdminId, LibraryVisibility.Public, blockExerciseIds: [shared], ct: Ct);

        var response = await owner.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var stored = await LoadSessionAsync(catalog.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Public);
        var copy = stored.ExerciseCopies.Should().ContainSingle().Subject;
        stored.Workouts.Single().Exercises.Single().ExerciseExternalId.Should().Be(copy.CopyId);
        stored.Attention.Should().ContainSingle().Which.Reason.Should().Be(SessionAttentionReason.ExerciseCopied);
        (await NotificationsAsync(SystemUsers.AdminId, NotificationType.SessionExerciseCopied)).Should().BeEmpty();

        await Mongo.SessionTemplates.DeleteOneAsync(t => t.ExternalId == catalog.ExternalId, Ct);
    }

    [Fact]
    public async Task LegacySessionWithoutCopyFields_ReadsBackWithEmptyLists()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(Mongo, me.UserId, LibraryVisibility.Private, ct: Ct);
        await Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == session.ExternalId,
            Builders<SessionTemplate>.Update.Unset(t => t.ExerciseCopies).Unset(t => t.Attention),
            cancellationToken: Ct);

        var stored = await LoadSessionAsync(session.ExternalId);

        stored.ExerciseCopies.Should().BeEmpty();
        stored.Attention.Should().BeEmpty();
    }
}
