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

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Real-Mongo checks for making a Shared exercise private: the owner's resolution of their own
/// Public workouts, and the copies other coaches' workouts keep.
/// </summary>
[Collection(TestCollection.Name)]
public class ExerciseMadePrivateIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<WorkoutTemplate> LoadWorkoutAsync(Guid id) =>
        Mongo.WorkoutTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private async Task<List<FormUp.Application.Domain.Entities.Notification>> NotificationsAsync(Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId && n.Type == NotificationType.WorkoutExerciseCopied)
            .ToListAsync(Ct);
    }

    [Fact]
    public async Task MakeWorkoutsPrivate_FlipsOwnPublicWorkoutsAndFlagsThem()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (publicId, publicVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);
        var (privateId, privateVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "MakeWorkoutsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var flipped = await LoadWorkoutAsync(publicId);
        flipped.Visibility.Should().Be(LibraryVisibility.Private);
        flipped.Version.Should().Be(publicVersion + 1);
        flipped.DefaultExercises.Single().ExerciseExternalId.Should().Be(shared);
        flipped.Attention.Should().ContainSingle(note => note.Reason == WorkoutAttentionReason.MadePrivate);

        var untouched = await LoadWorkoutAsync(privateId);
        untouched.Version.Should().Be(privateVersion);
        untouched.Attention.Should().BeEmpty();
        (await Mongo.Exercises.Find(e => e.ExternalId == shared).SingleAsync(Ct)).Visibility
            .Should().Be(ExerciseVisibility.Mine);
    }

    private Task<SessionTemplate> LoadSessionAsync(Guid id) =>
        Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    [Fact]
    public async Task MakeWorkoutsPrivate_OwnPublicSessionLinkingTheWorkoutWithoutTheExercise_GoesPrivateKeepingTheLink()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, workoutName) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var diverged = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);
        var alreadyPrivate = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}",
            WorkoutFixtures.ExerciseUpdate(1, "Mine", "MakeWorkoutsPrivate", "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadWorkoutAsync(workoutId)).Visibility.Should().Be(LibraryVisibility.Private);
        var stored = await LoadSessionAsync(diverged.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.WorkoutSources.Single().SourceWorkoutId.Should().Be(workoutId);
        var note = stored.Attention.Should().ContainSingle().Subject;
        note.Reason.Should().Be(SessionAttentionReason.MadePrivate);
        note.WorkoutName.Should().Be(workoutName);
        (await LoadSessionAsync(alreadyPrivate.ExternalId)).Version.Should().Be(1);
    }

    [Fact]
    public async Task MakeWorkoutsPrivate_SessionHoldingTheExerciseAndLinkingTheWorkout_KeepsTheSingleExerciseNote()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, workoutName) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var holding = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Public, blockExerciseIds: [shared],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}",
            WorkoutFixtures.ExerciseUpdate(1, "Mine", "MakeWorkoutsPrivate", "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadSessionAsync(holding.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        var note = stored.Attention.Should().ContainSingle().Subject;
        note.Reason.Should().Be(SessionAttentionReason.MadePrivate);
        note.ExerciseName.Should().Be("Bench press");
        note.WorkoutName.Should().BeNull();
        stored.Version.Should().Be(2);
    }

    [Fact]
    public async Task OtherCoach_PublicSessionLinkingTheirOwnWorkoutThatWentPrivate_GoesPrivate()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var (workoutId, _, workoutName) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var diverged = await WorkoutFixtures.InsertSessionAsync(
            Mongo, coach.UserId, LibraryVisibility.Public, blockExerciseIds: [Guid.NewGuid()],
            sourceWorkoutId: workoutId, sourceWorkoutName: workoutName, ct: Ct);

        var response = await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadWorkoutAsync(workoutId)).Visibility.Should().Be(LibraryVisibility.Private);
        var stored = await LoadSessionAsync(diverged.ExternalId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.WorkoutSources.Single().SourceWorkoutId.Should().Be(workoutId);
        stored.Attention.Should().ContainSingle().Which.WorkoutName.Should().Be(workoutName);
    }

    [Fact]
    public async Task RemoveFromWorkouts_DropsRowsRenumbersAndDissolvesLoneSupersets()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keepA = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keepB = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keepC = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (workoutId, version, _) = await WorkoutFixtures.CreateWorkoutAsync(me.Http, "Public",
        [
            WorkoutFixtures.Row(keepA, "A", 1, supersetGroup: 1),
            WorkoutFixtures.Row(shared, "Removed", 2, supersetGroup: 1),
            WorkoutFixtures.Row(keepB, "B", 3, supersetGroup: 2),
            WorkoutFixtures.Row(keepC, "C", 4, supersetGroup: 2),
        ], Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await LoadWorkoutAsync(workoutId);
        stored.Visibility.Should().Be(LibraryVisibility.Public);
        stored.Version.Should().Be(version + 1);
        stored.DefaultExercises.Select(e => (e.ExerciseName, e.Order, e.SupersetGroup)).Should().Equal(
            ("A", 1, (int?)null), ("B", 2, 2), ("C", 3, 2));
        stored.Attention.Should().ContainSingle(note => note.Reason == WorkoutAttentionReason.ExerciseRemoved);
    }

    [Fact]
    public async Task Resolution_WithStaleExerciseVersion_Returns409AndTouchesNoWorkout()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (workoutId, version, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(7, "Mine", "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.ExerciseVersionConflict);
        var stored = await LoadWorkoutAsync(workoutId);
        stored.Version.Should().Be(version);
        stored.DefaultExercises.Should().ContainSingle();
    }

    [Fact]
    public async Task Resend_AfterWorkoutsWereResolved_SucceedsWithoutTheListing()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        await WorkoutFixtures.CreateWorkoutAsync(me.Http, "Public", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        // The first attempt lost the exercise write after the workouts were already made private.
        await Mongo.WorkoutTemplates.UpdateManyAsync(
            t => t.OwnerTrainerId == me.UserId,
            Builders<WorkoutTemplate>.Update.Set(t => t.Visibility, LibraryVisibility.Private),
            cancellationToken: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task InvalidResolution_Returns400()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);

        var response = await me.Http.PutAsJsonAsync(
            $"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", "DeleteEverything"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task OtherCoaches_GetOneCopyEachAcrossAllTheirWorkouts_WithNoLinkToTheOwner()
    {
        var owner = await TestActors.Trainer(factory).WithName("Zuzana", "Ownerova").CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).WithLanguage("cs").CreateAsync(Ct);
        var coachC = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var other = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (ownersPrivate, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            owner.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (bPublic, bPublicVersion, bPublicName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1), WorkoutFixtures.Row(other, "Other", 2)], Ct);
        var (bPrivate, _, bPrivateName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (cWorkout, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coachC.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);

        var response = await owner.Http.PutAsJsonAsync(
            $"/exercises/{shared}",
            WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Bench press"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var storedPublic = await LoadWorkoutAsync(bPublic);
        var storedPrivate = await LoadWorkoutAsync(bPrivate);
        var copyOfB = storedPublic.ExerciseCopies.Should().ContainSingle().Subject;
        storedPrivate.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copyOfB.CopyId);
        storedPublic.DefaultExercises.Select(e => e.ExerciseExternalId).Should().Equal(copyOfB.CopyId, other);
        storedPrivate.DefaultExercises.Single().ExerciseExternalId.Should().Be(copyOfB.CopyId);
        storedPublic.Version.Should().Be(bPublicVersion + 1);
        storedPublic.Attention.First().CopyId.Should().Be(copyOfB.CopyId);
        copyOfB.Name.Should().Be("Bench press");
        copyOfB.MainMuscles.Should().Equal(MuscleGroup.Chest);
        copyOfB.InstructionSteps.Should().BeEmpty();

        var copyOfC = (await LoadWorkoutAsync(cWorkout)).ExerciseCopies.Should().ContainSingle().Subject;
        copyOfC.CopyId.Should().NotBe(copyOfB.CopyId);

        var ownersWorkout = await LoadWorkoutAsync(ownersPrivate);
        ownersWorkout.ExerciseCopies.Should().BeEmpty();
        ownersWorkout.DefaultExercises.Single().ExerciseExternalId.Should().Be(shared);

        var notificationsB = await NotificationsAsync(coachB.UserId);
        var notification = notificationsB.Should().ContainSingle().Subject;
        (await NotificationsAsync(coachC.UserId)).Should().ContainSingle();
        (await NotificationsAsync(owner.UserId)).Should().BeEmpty();
        notification.Body.Should().Contain("soukromý").And.Contain(bPublicName).And.Contain(bPrivateName);
        var movedPart = notification.Body[notification.Body.IndexOf("zůstaly jen ve vaší knihovně", StringComparison.Ordinal)..];
        movedPart.Should().Contain(bPublicName).And.NotContain(bPrivateName);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Private);
        storedPublic.Attention.Select(note => note.Reason).Should().Equal(
            WorkoutAttentionReason.ExerciseCopied, WorkoutAttentionReason.MadePrivate);
        storedPrivate.Visibility.Should().Be(LibraryVisibility.Private);
        storedPrivate.Attention.Should().ContainSingle().Which.Reason.Should().Be(WorkoutAttentionReason.ExerciseCopied);
        $"{notification.Title} {notification.Body} {notification.Data}".Should().NotContain("Ownerova");

        using var data = JsonDocument.Parse(notification.Data!);
        data.RootElement.GetProperty("copyId").GetString().Should().Be(copyOfB.CopyId.ToString());
        data.RootElement.GetProperty("exerciseName").GetString().Should().Be("Bench press");
        data.RootElement.GetProperty("workoutIds").GetString()!.Split(',')
            .Select(Guid.Parse).Should().BeEquivalentTo([bPublic, bPrivate]);
    }

    [Fact]
    public async Task OtherCoachWithOnlyPrivateWorkouts_GetsTheNormalTextWithoutMovedList()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).WithLanguage("en").CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, version, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        (await owner.Http.PutAsJsonAsync($"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var notification = (await NotificationsAsync(coach.UserId)).Should().ContainSingle().Subject;
        notification.Body.Should().Contain("keep a copy").And.NotContain("no longer public");
        notification.Data.Should().NotContain("privateWorkoutNames");
        var stored = await LoadWorkoutAsync(workoutId);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.Version.Should().Be(version + 1);
        stored.Attention.Should().ContainSingle();
    }

    [Fact]
    public async Task PublicWorkoutHoldingACopy_CannotBecomePublicAgain_UntilTheCopyIsSavedAndShared()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Fly", Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Public", [WorkoutFixtures.Row(shared, "Fly", 1)], Ct);
        (await owner.Http.PutAsJsonAsync($"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine", name: "Fly"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var workout = await LoadWorkoutAsync(workoutId);
        var copyId = workout.ExerciseCopies.Single().CopyId;

        // The client echoes the row as it read it; the copy comes from the stored workout.
        var refused = await coach.Http.PutAsJsonAsync($"/training/workout-templates/{workoutId}", new
        {
            Name = "Back to public",
            workout.Version,
            Visibility = "Public",
            DefaultExercises = new[] { WorkoutFixtures.Row(copyId, "Renamed by the client", 1) },
        }, Ct);

        refused.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await refused.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.WorkoutTemplateHasPrivateExercises);
        var offender = json.GetProperty("privateExercises").EnumerateArray().Single();
        offender.GetProperty("exerciseId").GetGuid().Should().Be(copyId);
        offender.GetProperty("name").GetString().Should().Be("Fly");
        (await LoadWorkoutAsync(workoutId)).Version.Should().Be(workout.Version);

        var saved = await coach.Http.PostAsJsonAsync($"/exercises/workout-copies/{copyId}/save", new { }, Ct);
        saved.StatusCode.Should().Be(HttpStatusCode.OK);
        var newExercise = (await saved.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("exercise");
        var afterSave = await LoadWorkoutAsync(workoutId);
        var publicRow = new[] { WorkoutFixtures.Row(newExercise.GetProperty("exerciseId").GetGuid(), "Fly", 1) };

        // The saved exercise is Mine, so the existing private-exercise guard still blocks Public.
        var stillRefused = await coach.Http.PutAsJsonAsync($"/training/workout-templates/{workoutId}", new
        {
            Name = "Public again",
            afterSave.Version,
            Visibility = "Public",
            DefaultExercises = publicRow,
        }, Ct);
        stillRefused.StatusCode.Should().Be(HttpStatusCode.Conflict);

        var newId = newExercise.GetProperty("exerciseId").GetGuid();
        (await coach.Http.PutAsJsonAsync($"/exercises/{newId}", WorkoutFixtures.ExerciseUpdate(
            newExercise.GetProperty("version").GetInt32(), "Shared"), Ct)).StatusCode.Should().Be(HttpStatusCode.OK);

        var allowed = await coach.Http.PutAsJsonAsync($"/training/workout-templates/{workoutId}", new
        {
            Name = "Public again",
            afterSave.Version,
            Visibility = "Public",
            DefaultExercises = publicRow,
        }, Ct);
        allowed.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadWorkoutAsync(workoutId)).Visibility.Should().Be(LibraryVisibility.Public);
    }

    [Fact]
    public async Task Copy_KeepsYouTubeLinkButDropsUploadedMedia()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var withYouTube = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var withUpload = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(coach.Http, "Private",
        [
            WorkoutFixtures.Row(withYouTube, "YouTube", 1),
            WorkoutFixtures.Row(withUpload, "Upload", 2),
        ], Ct);
        await Mongo.Exercises.UpdateOneAsync(
            e => e.ExternalId == withYouTube,
            Builders<Exercise>.Update.Set(e => e.VideoUrl, "https://www.youtube.com/watch?v=abcdefghijk"),
            cancellationToken: Ct);
        // Video files can no longer be uploaded (#2617), so the uploaded media is the thumbnail only.
        await Mongo.Exercises.UpdateOneAsync(
            e => e.ExternalId == withUpload,
            Builders<Exercise>.Update.Set(e => e.ThumbnailUrl, "https://blob.example/exercises/thumb.jpg"),
            cancellationToken: Ct);

        foreach (var id in new[] { withYouTube, withUpload })
        {
            var current = await Mongo.Exercises.Find(e => e.ExternalId == id).SingleAsync(Ct);
            (await owner.Http.PutAsJsonAsync($"/exercises/{id}", new
            {
                current.Name,
                current.Version,
                MainMuscles = new[] { "Chest" },
                Category = "Strength",
                Difficulty = "Intermediate",
                Visibility = "Mine",
                current.VideoUrl,
                current.ThumbnailUrl,
            }, Ct)).StatusCode.Should().Be(HttpStatusCode.OK);
        }

        var copies = (await LoadWorkoutAsync(workoutId)).ExerciseCopies;
        copies.Should().HaveCount(2);
        copies.Where(c => c.VideoUrl != null).Select(c => c.VideoUrl)
            .Should().Equal("https://www.youtube.com/watch?v=abcdefghijk");
    }

    [Fact]
    public async Task OtherCoachesOpenEditor_AfterTheCopyStep_GetsAVersionConflict()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, version, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        (await owner.Http.PutAsJsonAsync($"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine"), Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var stale = await coach.Http.PutAsJsonAsync($"/training/workout-templates/{workoutId}", new
        {
            Name = "Edited in a stale editor",
            Version = version,
            DefaultExercises = new[] { WorkoutFixtures.Row(shared, "Press", 1) },
        }, Ct);

        stale.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await stale.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);
    }

    [Fact]
    public async Task NotificationFailure_DoesNotFailTheExerciseChange()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        // A recipient that no longer exists makes the notification insert fail; the change must still land.
        await Mongo.WorkoutTemplates.UpdateOneAsync(
            t => t.ExternalId == workoutId,
            Builders<WorkoutTemplate>.Update.Set(t => t.OwnerTrainerId, Guid.NewGuid()),
            cancellationToken: Ct);

        var response = await owner.Http.PutAsJsonAsync($"/exercises/{shared}", WorkoutFixtures.ExerciseUpdate(1, "Mine"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await LoadWorkoutAsync(workoutId)).ExerciseCopies.Should().ContainSingle();
    }
}
