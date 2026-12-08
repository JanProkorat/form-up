using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for what happens to session templates that link a library workout when it
/// becomes private or is deleted: the owner's choice for their own sessions, the unlinking of other
/// coaches' blocks, and the cascade from an exercise made private. The mocked collection ignores
/// filters, so ownership and visibility are proven here.
/// </summary>
[Collection(TestCollection.Name)]
public class WorkoutWithdrawnSessionsIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<SessionTemplate> LoadSessionAsync(Guid id) =>
        Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private async Task<List<FormUp.Application.Domain.Entities.Notification>> NotificationsAsync(Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId && n.Type == NotificationType.SessionWorkoutUnlinked)
            .ToListAsync(Ct);
    }

    private static string DeleteUrl(Guid workoutId, int version, string? resolution = null) =>
        $"/training/workout-templates/{workoutId}?version={version}"
        + (resolution is null ? "" : $"&publicSessionResolution={resolution}");

    private async Task<(Guid Id, int Version, string Name, object[] Rows)> PublicWorkoutAsync(Actor owner)
    {
        var exercise = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        object[] rows = [WorkoutFixtures.Row(exercise, "Press", 1)];
        var (id, version, name) = await WorkoutFixtures.CreateWorkoutAsync(owner.Http, "Public", rows, Ct);
        return (id, version, name, rows);
    }

    [Fact]
    public async Task MakePrivate_OtherCoachesBlocks_LoseTheirLinkAndTheirPublicSessionsGoPrivate()
    {
        var owner = await TestActors.Trainer(factory).WithName("Zuzana", "Ownerova").CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).WithLanguage("cs").CreateAsync(Ct);
        var (workoutId, version, workoutName, rows) = await PublicWorkoutAsync(owner);
        var publicSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);
        var privateSession = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Private, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);
        var unrelated = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: Guid.NewGuid(), ct: Ct);
        var catalog = await WorkoutFixtures.InsertSessionAsync(
            Mongo, SystemUsers.AdminId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);

        var response = await owner.Http.PutAsJsonAsync(
            $"/training/workout-templates/{workoutId}",
            WorkoutFixtures.WorkoutUpdate(workoutName, version, rows, "Private"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var storedPublic = await LoadSessionAsync(publicSession.ExternalId);
        var link = storedPublic.WorkoutSources.Single();
        link.SourceWorkoutId.Should().BeNull();
        link.SourceWorkoutName.Should().Be(workoutName);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Private);
        storedPublic.Version.Should().Be(2);
        storedPublic.Workouts.Should().ContainSingle();
        storedPublic.Attention.Select(note => note.Reason).Should().Equal(
            SessionAttentionReason.WorkoutUnlinked, SessionAttentionReason.MadePrivate);
        storedPublic.Attention.First().WorkoutName.Should().Be(workoutName);

        var storedPrivate = await LoadSessionAsync(privateSession.ExternalId);
        storedPrivate.WorkoutSources.Single().SourceWorkoutId.Should().BeNull();
        storedPrivate.Attention.Should().ContainSingle().Which.Reason.Should().Be(SessionAttentionReason.WorkoutUnlinked);
        storedPrivate.Version.Should().Be(2);

        (await LoadSessionAsync(unrelated.ExternalId)).Version.Should().Be(1);

        var catalogStored = await LoadSessionAsync(catalog.ExternalId);
        catalogStored.Visibility.Should().Be(LibraryVisibility.Public);
        catalogStored.WorkoutSources.Single().SourceWorkoutId.Should().BeNull();
        (await NotificationsAsync(SystemUsers.AdminId)).Should().BeEmpty();
        await Mongo.SessionTemplates.DeleteOneAsync(t => t.ExternalId == catalog.ExternalId, Ct);

        var notification = (await NotificationsAsync(coach.UserId)).Should().ContainSingle().Subject;
        notification.Body.Should().Contain(workoutName).And.Contain(publicSession.Name).And.NotContain(privateSession.Name);
        $"{notification.Title} {notification.Body} {notification.Data}".Should().NotContain("Ownerova");
    }

    [Fact]
    public async Task MakePrivate_OwnPublicSessionsWithoutResolution_Returns409NamingOnlyOwnSessions()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, rows) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);
        var ownPrivate = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);
        var others = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{workoutId}", WorkoutFixtures.WorkoutUpdate(name, version, rows, "Private"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.WorkoutUsedInPublicSession);
        json.GetProperty("publicSessions").EnumerateArray().Select(s => s.GetProperty("sessionId").GetGuid())
            .Should().Equal(own.ExternalId);
        json.GetProperty("resolutions").EnumerateArray().Select(r => r.GetString())
            .Should().Equal("MakeSessionsPrivate", "RemoveFromSessions");
        json.ToString().Should().NotContain(others.Name).And.NotContain(ownPrivate.Name);
        (await Mongo.WorkoutTemplates.Find(t => t.ExternalId == workoutId).SingleAsync(Ct)).Visibility
            .Should().Be(LibraryVisibility.Public);
        (await LoadSessionAsync(others.ExternalId)).WorkoutSources.Single().SourceWorkoutId.Should().Be(workoutId);
    }

    [Fact]
    public async Task MakePrivate_MakeSessionsPrivate_FlipsOwnPublicSessionsAndKeepsTheLink()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, rows) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{workoutId}",
            WorkoutFixtures.WorkoutUpdate(name, version, rows, "Private", "MakeSessionsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadSessionAsync(own.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.WorkoutSources.Single().SourceWorkoutId.Should().Be(workoutId);
        stored.Attention.Should().ContainSingle().Which.Reason.Should().Be(SessionAttentionReason.MadePrivate);
    }

    [Fact]
    public async Task MakePrivate_RemoveFromSessions_DropsTheLinkedBlocksAndKeepsTheSessionPublic()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, rows) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            standaloneExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{workoutId}",
            WorkoutFixtures.WorkoutUpdate(name, version, rows, "Private", "RemoveFromSessions"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadSessionAsync(own.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Public);
        stored.Workouts.Should().BeEmpty();
        stored.WorkoutSources.Should().BeEmpty();
        stored.StandaloneExercises.Should().ContainSingle();
        stored.Attention.Should().ContainSingle().Which.Reason.Should().Be(SessionAttentionReason.WorkoutRemoved);
    }

    [Fact]
    public async Task Delete_OwnSessionsWithoutResolution_Returns409AndDeletesNothing()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, _, _) = await PublicWorkoutAsync(me);
        var ownPrivate = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(workoutId, version), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.WorkoutUsedInSessions);
        var session = json.GetProperty("sessions").EnumerateArray().Should().ContainSingle().Subject;
        session.GetProperty("sessionId").GetGuid().Should().Be(ownPrivate.ExternalId);
        session.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        (await Mongo.WorkoutTemplates.CountDocumentsAsync(t => t.ExternalId == workoutId, cancellationToken: Ct))
            .Should().Be(1);
    }

    [Fact]
    public async Task Delete_MakeSessionsPrivate_UnlinksOwnBlocks_AndOtherCoachesGetTheDeletedNotification()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).WithLanguage("de").CreateAsync(Ct);
        var (workoutId, version, name, _) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: name, ct: Ct);
        var others = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: name, ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(workoutId, version, "MakeSessionsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var storedOwn = await LoadSessionAsync(own.ExternalId);
        storedOwn.Visibility.Should().Be(LibraryVisibility.Private);
        storedOwn.WorkoutSources.Single().SourceWorkoutId.Should().BeNull();
        storedOwn.Workouts.Should().ContainSingle();
        (await NotificationsAsync(me.UserId)).Should().BeEmpty();

        var storedOthers = await LoadSessionAsync(others.ExternalId);
        storedOthers.Visibility.Should().Be(LibraryVisibility.Private);
        storedOthers.WorkoutSources.Single().SourceWorkoutId.Should().BeNull();
        var notification = (await NotificationsAsync(coach.UserId)).Should().ContainSingle().Subject;
        notification.Title.Should().Contain("gelöscht");
        notification.Body.Should().Contain(name).And.Contain(others.Name);
    }

    [Fact]
    public async Task Delete_RemoveFromSessions_DropsTheBlocksFromOwnSessions()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, _, _) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(workoutId, version, "RemoveFromSessions"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var stored = await LoadSessionAsync(own.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Public);
        stored.Workouts.Should().BeEmpty();
        stored.WorkoutSources.Should().BeEmpty();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RemoveFromSessions_RecomputesTheStoredMinutes_AndKeepsTheCoachOverride(bool viaDelete)
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, rows) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            standaloneExerciseIds: [Guid.NewGuid()], sourceWorkoutId: workoutId, ct: Ct);

        // Block = 2 min, standalone row = 3 min, so the stored value is 5 until the block goes.
        own.Workouts[0].Exercises[0].Sets = [new ExerciseSet { DurationSeconds = 120, RestSeconds = 0 }];
        own.StandaloneExercises[0].Sets = [new ExerciseSet { DurationSeconds = 180, RestSeconds = 0 }];
        own.ComputedDurationMinutes = 5;
        own.EstimatedDurationMinutes = 45;
        await Mongo.SessionTemplates.ReplaceOneAsync(t => t.ExternalId == own.ExternalId, own, cancellationToken: Ct);

        var response = viaDelete
            ? await me.Http.DeleteAsync(DeleteUrl(workoutId, version, "RemoveFromSessions"), Ct)
            : await me.Http.PutAsJsonAsync(
                $"/training/workout-templates/{workoutId}",
                WorkoutFixtures.WorkoutUpdate(name, version, rows, "Private", "RemoveFromSessions"), Ct);

        response.IsSuccessStatusCode.Should().BeTrue();
        var stored = await LoadSessionAsync(own.ExternalId);
        stored.Workouts.Should().BeEmpty();
        stored.ComputedDurationMinutes.Should().Be(3);
        stored.EstimatedDurationMinutes.Should().Be(45);
    }

    [Fact]
    public async Task RemoveFromSessions_WritesAWorkoutRemovedNoteWithTheWorkoutName()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, _) = await PublicWorkoutAsync(me);
        var own = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: name, ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(workoutId, version, "RemoveFromSessions"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var note = (await LoadSessionAsync(own.ExternalId)).Attention.Should().ContainSingle().Subject;
        note.Reason.Should().Be(SessionAttentionReason.WorkoutRemoved);
        note.WorkoutName.Should().Be(name);
    }

    [Fact]
    public async Task InvalidSessionResolution_Returns400OnUpdateAndDelete()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var (workoutId, version, name, rows) = await PublicWorkoutAsync(me);

        var update = await me.Http.PutAsJsonAsync(
            $"/training/workout-templates/{workoutId}",
            WorkoutFixtures.WorkoutUpdate(name, version, rows, "Private", "DeleteEverything"), Ct);
        var delete = await me.Http.DeleteAsync(DeleteUrl(workoutId, version, "DeleteEverything"), Ct);

        update.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        delete.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ExerciseMadePrivate_CascadesToSessionsLinkingTheWorkoutsThatWentPrivate()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coachC = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var (ownersWorkout, _, ownersName) = await WorkoutFixtures.CreateWorkoutAsync(
            owner.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (bWorkout, _, bName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var cLinksOwners = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coachC.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: ownersWorkout, sourceWorkoutName: ownersName, ct: Ct);
        var cLinksB = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coachC.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: bWorkout, sourceWorkoutName: bName, ct: Ct);

        var response = await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}",
            WorkoutFixtures.ExerciseUpdate(1, "Mine", "MakeWorkoutsPrivate", "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        foreach (var session in new[] { cLinksOwners, cLinksB })
        {
            var stored = await LoadSessionAsync(session.ExternalId);
            stored.WorkoutSources.Single().SourceWorkoutId.Should().BeNull();
            stored.Visibility.Should().Be(LibraryVisibility.Private);
        }

        (await NotificationsAsync(coachC.UserId)).Should().HaveCount(2);
    }

    [Fact]
    public async Task PublicSession_WithACutLink_IsNotRefusedAsPrivateContent()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: Guid.NewGuid(), ct: Ct);
        await Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == session.ExternalId,
            Builders<SessionTemplate>.Update.Set("workoutSources.$[].sourceWorkoutId", BsonNullValue()),
            cancellationToken: Ct);
        var stored = await LoadSessionAsync(session.ExternalId);

        var response = await me.Http.PutAsJsonAsync($"/training/session-templates/{session.ExternalId}", new
        {
            stored.Name,
            Difficulty = "Beginner",
            Visibility = "Public",
            Format = "Standard",
            stored.Workouts,
            StandaloneExercises = stored.StandaloneExercises,
            WorkoutSources = Array.Empty<object>(),
            stored.Version,
        }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static MongoDB.Bson.BsonValue BsonNullValue() => MongoDB.Bson.BsonNull.Value;
}
