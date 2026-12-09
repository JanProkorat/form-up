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
/// Real-Mongo checks for deleting an exercise: the owner's choice for their own workouts, and the
/// copies other coaches' workouts keep.
/// </summary>
[Collection(TestCollection.Name)]
public class ExerciseDeletedIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private Task<WorkoutTemplate> LoadWorkoutAsync(Guid id) =>
        Mongo.WorkoutTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);

    private Task<Exercise> LoadExerciseAsync(Guid id) =>
        Mongo.Exercises.Find(e => e.ExternalId == id).SingleAsync(Ct);

    private async Task<List<FormUp.Application.Domain.Entities.Notification>> NotificationsAsync(Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId && n.Type == NotificationType.WorkoutExerciseCopied)
            .ToListAsync(Ct);
    }

    private static string DeleteUrl(Guid exerciseId, int version, string? resolution = null) =>
        $"/exercises/{exerciseId}?version={version}" + (resolution is null ? "" : $"&publicWorkoutResolution={resolution}");

    [Fact]
    public async Task OwnWorkoutsWithoutResolution_Returns409ListingPublicAndPrivate_AndWritesNothing()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (publicId, publicVersion, publicName) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);
        var (privateId, privateVersion, privateName) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);
        var (otherId, otherVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        json.GetProperty("errorCode").GetString().Should().Be(ErrorCodes.ExerciseUsedInWorkouts);
        json.GetProperty("workouts").EnumerateArray()
            .Select(w => (w.GetProperty("workoutId").GetGuid(), w.GetProperty("name").GetString(), w.GetProperty("isPublic").GetBoolean()))
            .Should().BeEquivalentTo([(publicId, publicName, true), (privateId, privateName, false)]);
        json.GetProperty("resolutions").EnumerateArray().Select(r => r.GetString())
            .Should().Equal("MakeWorkoutsPrivate", "RemoveFromWorkouts");

        (await LoadExerciseAsync(shared)).IsActive.Should().BeTrue();
        (await LoadWorkoutAsync(publicId)).Version.Should().Be(publicVersion);
        (await LoadWorkoutAsync(privateId)).Version.Should().Be(privateVersion);
        var untouched = await LoadWorkoutAsync(otherId);
        untouched.Version.Should().Be(otherVersion);
        untouched.ExerciseCopies.Should().BeEmpty();
        (await NotificationsAsync(coach.UserId)).Should().BeEmpty();
    }

    [Fact]
    public async Task MakeWorkoutsPrivate_KeepsOneCopyInEveryOwnWorkout_AndDeletes()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", "Bench press", Ct);
        var (publicId, publicVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (privateId, privateVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1, "MakeWorkoutsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadExerciseAsync(shared)).IsActive.Should().BeFalse();

        var storedPublic = await LoadWorkoutAsync(publicId);
        var storedPrivate = await LoadWorkoutAsync(privateId);
        var copy = storedPublic.ExerciseCopies.Should().ContainSingle().Subject;
        storedPrivate.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copy.CopyId);
        copy.Name.Should().Be("Bench press");
        storedPublic.DefaultExercises.Single().ExerciseExternalId.Should().Be(copy.CopyId);
        storedPrivate.DefaultExercises.Single().ExerciseExternalId.Should().Be(copy.CopyId);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Private);
        storedPublic.Version.Should().Be(publicVersion + 1);
        storedPublic.Attention.Select(note => note.Reason).Should().Equal(
            WorkoutAttentionReason.ExerciseCopied, WorkoutAttentionReason.MadePrivate);
        storedPrivate.Visibility.Should().Be(LibraryVisibility.Private);
        storedPrivate.Version.Should().Be(privateVersion + 1);
        storedPrivate.Attention.Should().ContainSingle().Which.Reason.Should().Be(WorkoutAttentionReason.ExerciseCopied);
        (await NotificationsAsync(me.UserId)).Should().BeEmpty();
    }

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

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1, "MakeWorkoutsPrivate"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadWorkoutAsync(workoutId)).Visibility.Should().Be(LibraryVisibility.Private);
        var stored = await Mongo.SessionTemplates.Find(t => t.ExternalId == diverged.ExternalId).SingleAsync(Ct);
        stored.Visibility.Should().Be(LibraryVisibility.Private);
        stored.WorkoutSources.Single().SourceWorkoutId.Should().Be(workoutId);
        var note = stored.Attention.Should().ContainSingle().Subject;
        note.Reason.Should().Be(SessionAttentionReason.MadePrivate);
        note.WorkoutName.Should().Be(workoutName);
    }

    [Fact]
    public async Task RemoveFromWorkouts_DropsRowsFromEveryOwnWorkout_AndDeletes()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keepA = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var keepB = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (publicId, publicVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(me.Http, "Public",
        [
            WorkoutFixtures.Row(shared, "Removed", 1, supersetGroup: 1),
            WorkoutFixtures.Row(keepA, "A", 2, supersetGroup: 1),
            WorkoutFixtures.Row(keepB, "B", 3),
        ], Ct);
        var (privateId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Removed", 1)], Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1, "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadExerciseAsync(shared)).IsActive.Should().BeFalse();
        var storedPublic = await LoadWorkoutAsync(publicId);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Public);
        storedPublic.Version.Should().Be(publicVersion + 1);
        storedPublic.DefaultExercises.Select(e => (e.ExerciseName, e.Order, e.SupersetGroup)).Should().Equal(
            ("A", 1, (int?)null), ("B", 2, (int?)null));
        storedPublic.Attention.Should().ContainSingle().Which.Reason.Should().Be(WorkoutAttentionReason.ExerciseRemoved);
        var storedPrivate = await LoadWorkoutAsync(privateId);
        storedPrivate.DefaultExercises.Should().BeEmpty();
        storedPrivate.ExerciseCopies.Should().BeEmpty();
    }

    [Fact]
    public async Task OtherCoaches_GetACopyAndTheDeletedNotification_WithoutNamingTheOwner()
    {
        var owner = await TestActors.Trainer(factory).WithName("Zuzana", "Ownerova").CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).WithLanguage("cs").CreateAsync(Ct);
        var coachC = await TestActors.Trainer(factory).WithLanguage("en").CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", "Bench press", Ct);
        var (bPublic, bPublicVersion, bPublicName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Public", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (bPrivate, _, bPrivateName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);
        var (cWorkout, _, cName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachC.Http, "Private", [WorkoutFixtures.Row(shared, "Bench press", 1)], Ct);

        var response = await owner.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadExerciseAsync(shared)).IsActive.Should().BeFalse();

        var storedPublic = await LoadWorkoutAsync(bPublic);
        var copyOfB = storedPublic.ExerciseCopies.Should().ContainSingle().Subject;
        (await LoadWorkoutAsync(bPrivate)).ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().Be(copyOfB.CopyId);
        storedPublic.Visibility.Should().Be(LibraryVisibility.Private);
        storedPublic.Version.Should().Be(bPublicVersion + 1);
        storedPublic.Attention.Select(note => note.Reason).Should().Equal(
            WorkoutAttentionReason.ExerciseCopied, WorkoutAttentionReason.MadePrivate);
        var copyOfC = (await LoadWorkoutAsync(cWorkout)).ExerciseCopies.Should().ContainSingle().Subject;
        copyOfC.CopyId.Should().NotBe(copyOfB.CopyId);

        var notificationB = (await NotificationsAsync(coachB.UserId)).Should().ContainSingle().Subject;
        notificationB.Title.Should().Be("Cvik byl smazán");
        notificationB.Body.Should().Contain("byl smazán").And.Contain(bPublicName).And.Contain(bPrivateName);
        notificationB.Body[notificationB.Body.IndexOf("zůstaly jen ve vaší knihovně", StringComparison.Ordinal)..]
            .Should().Contain(bPublicName).And.NotContain(bPrivateName);

        var notificationC = (await NotificationsAsync(coachC.UserId)).Should().ContainSingle().Subject;
        notificationC.Title.Should().Be("Exercise was deleted");
        notificationC.Body.Should().Contain("was deleted").And.Contain(cName).And.NotContain("no longer public");
        notificationC.Data.Should().NotContain("privateWorkoutNames");

        (await NotificationsAsync(owner.UserId)).Should().BeEmpty();
        $"{notificationB.Title} {notificationB.Body} {notificationB.Data} {notificationC.Body} {notificationC.Data}"
            .Should().NotContain("Ownerova");
        using var data = JsonDocument.Parse(notificationB.Data!);
        data.RootElement.GetProperty("copyId").GetString().Should().Be(copyOfB.CopyId.ToString());
    }

    [Fact]
    public async Task StaleVersion_Returns409_BeforeAnyWorkoutIsTouched()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);
        var (ownId, ownVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            me.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);
        var (otherId, otherVersion, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 7, "RemoveFromWorkouts"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.ExerciseVersionConflict);
        (await LoadWorkoutAsync(ownId)).Version.Should().Be(ownVersion);
        (await LoadWorkoutAsync(ownId)).DefaultExercises.Should().ContainSingle();
        (await LoadWorkoutAsync(otherId)).Version.Should().Be(otherVersion);
        (await LoadExerciseAsync(shared)).IsActive.Should().BeTrue();
    }

    [Fact]
    public async Task InvalidResolution_Returns400()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(me.Http, "Shared", ct: Ct);

        var response = await me.Http.DeleteAsync(DeleteUrl(shared, 1, "DeleteEverything"), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await LoadExerciseAsync(shared)).IsActive.Should().BeTrue();
    }

    [Fact]
    public async Task RepeatDelete_Returns404_WithoutASecondCopyOrNotification()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        (await owner.Http.DeleteAsync(DeleteUrl(shared, 1), Ct)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var afterFirst = await LoadWorkoutAsync(workoutId);

        var repeat = await owner.Http.DeleteAsync(DeleteUrl(shared, 2), Ct);

        repeat.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var afterSecond = await LoadWorkoutAsync(workoutId);
        afterSecond.Version.Should().Be(afterFirst.Version);
        afterSecond.ExerciseCopies.Should().ContainSingle();
        (await NotificationsAsync(coach.UserId)).Should().ContainSingle();
    }

    [Fact]
    public async Task NotificationFailure_DoesNotFailTheDelete()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var shared = await WorkoutFixtures.CreateExerciseAsync(owner.Http, "Shared", ct: Ct);
        var (workoutId, _, _) = await WorkoutFixtures.CreateWorkoutAsync(
            coach.Http, "Private", [WorkoutFixtures.Row(shared, "Press", 1)], Ct);

        // A recipient that no longer exists makes the notification insert fail; the delete must still land.
        await Mongo.WorkoutTemplates.UpdateOneAsync(
            t => t.ExternalId == workoutId,
            Builders<WorkoutTemplate>.Update.Set(t => t.OwnerTrainerId, Guid.NewGuid()),
            cancellationToken: Ct);

        var response = await owner.Http.DeleteAsync(DeleteUrl(shared, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadWorkoutAsync(workoutId)).ExerciseCopies.Should().ContainSingle();
        (await LoadExerciseAsync(shared)).IsActive.Should().BeFalse();
    }

    [Fact]
    public async Task AdminDeletingASystemExercise_GivesEveryCoachACopy_AndNotifiesThem()
    {
        var admin = await TestActors.Admin(factory).CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).WithLanguage("cs").CreateAsync(Ct);
        var coachC = await TestActors.Trainer(factory).WithLanguage("en").CreateAsync(Ct);
        var systemExercise = new Exercise
        {
            ExternalId = Guid.NewGuid(),
            Name = "System squat",
            MainMuscles = [MuscleGroup.Quadriceps],
            Visibility = ExerciseVisibility.System,
            IsActive = true,
            DateCreated = DateTime.UtcNow,
            Version = 1,
        };
        await Mongo.Exercises.InsertOneAsync(systemExercise, cancellationToken: Ct);
        var (bPublic, _, bPublicName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachB.Http, "Public", [WorkoutFixtures.Row(systemExercise.ExternalId, "System squat", 1)], Ct);
        var (cPrivate, _, cPrivateName) = await WorkoutFixtures.CreateWorkoutAsync(
            coachC.Http, "Private", [WorkoutFixtures.Row(systemExercise.ExternalId, "System squat", 1)], Ct);

        var response = await admin.Http.DeleteAsync(DeleteUrl(systemExercise.ExternalId, 1), Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await LoadExerciseAsync(systemExercise.ExternalId)).IsActive.Should().BeFalse();

        var storedB = await LoadWorkoutAsync(bPublic);
        var copyOfB = storedB.ExerciseCopies.Should().ContainSingle().Subject;
        storedB.Visibility.Should().Be(LibraryVisibility.Private);
        storedB.Attention.Select(note => note.Reason).Should().Equal(
            WorkoutAttentionReason.ExerciseCopied, WorkoutAttentionReason.MadePrivate);
        var storedC = await LoadWorkoutAsync(cPrivate);
        storedC.ExerciseCopies.Should().ContainSingle().Which.CopyId.Should().NotBe(copyOfB.CopyId);
        storedC.Attention.Should().ContainSingle().Which.Reason.Should().Be(WorkoutAttentionReason.ExerciseCopied);

        var notificationB = (await NotificationsAsync(coachB.UserId)).Should().ContainSingle().Subject;
        notificationB.Body.Should().Contain("byl smazán").And.Contain("už nejsou veřejné").And.Contain(bPublicName);
        var notificationC = (await NotificationsAsync(coachC.UserId)).Should().ContainSingle().Subject;
        notificationC.Body.Should().Contain("was deleted").And.Contain(cPrivateName).And.NotContain("no longer public");
        (await NotificationsAsync(admin.UserId)).Should().BeEmpty();
    }
}
