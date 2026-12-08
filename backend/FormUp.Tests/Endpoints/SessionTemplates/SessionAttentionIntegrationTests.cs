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
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for dismissing a session's attention flags and for who sees the copies and
/// flags in the list and detail responses. The mocked collection ignores filters, so ownership and
/// visibility are proven here.
/// </summary>
[Collection(TestCollection.Name)]
public class SessionAttentionIntegrationTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static string DismissUrl(Guid id) => $"/training/session-templates/{id}/attention/dismiss";

    private async Task<SessionTemplate> InsertFlaggedAsync(Guid ownerId, LibraryVisibility visibility)
    {
        var copyId = Guid.NewGuid();
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, ownerId, visibility, standaloneExerciseIds: [copyId], ct: Ct);
        await Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == session.ExternalId,
            Builders<SessionTemplate>.Update
                .Set(t => t.ExerciseCopies, [new WorkoutExerciseCopy
                {
                    CopyId = copyId,
                    Name = "Copied press",
                    MainMuscles = [MuscleGroup.Calves],
                    Category = ExerciseCategory.Strength,
                    Difficulty = ExerciseDifficulty.Beginner,
                }])
                .Set(t => t.Attention, [new SessionAttentionNote
                {
                    Reason = SessionAttentionReason.ExerciseCopied,
                    ExerciseName = "Press",
                    CopyId = copyId,
                    CreatedAt = DateTime.UtcNow,
                }]),
            cancellationToken: Ct);
        return await Mongo.SessionTemplates.Find(t => t.ExternalId == session.ExternalId).SingleAsync(Ct);
    }

    [Fact]
    public async Task Dismiss_OwnSession_Returns204_ClearsFlagsAndKeepsVersion()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var session = await InsertFlaggedAsync(me.UserId, LibraryVisibility.Private);

        var response = await me.Http.PostAsJsonAsync(DismissUrl(session.ExternalId), new { }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var stored = await Mongo.SessionTemplates.Find(t => t.ExternalId == session.ExternalId).SingleAsync(Ct);
        stored.Attention.Should().BeEmpty();
        stored.ExerciseCopies.Should().ContainSingle();
        stored.Version.Should().Be(session.Version);
    }

    [Fact]
    public async Task Dismiss_OthersSessions_HidesPrivateAndRefusesPublicWithoutTouchingThem()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var privateSession = await InsertFlaggedAsync(other.UserId, LibraryVisibility.Private);
        var publicSession = await InsertFlaggedAsync(other.UserId, LibraryVisibility.Public);

        var privateResponse = await me.Http.PostAsJsonAsync(DismissUrl(privateSession.ExternalId), new { }, Ct);
        var publicResponse = await me.Http.PostAsJsonAsync(DismissUrl(publicSession.ExternalId), new { }, Ct);
        var missingResponse = await me.Http.PostAsJsonAsync(DismissUrl(Guid.NewGuid()), new { }, Ct);

        privateResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);
        missingResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);
        publicResponse.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        foreach (var id in new[] { privateSession.ExternalId, publicSession.ExternalId })
        {
            var stored = await Mongo.SessionTemplates.Find(t => t.ExternalId == id).SingleAsync(Ct);
            stored.Attention.Should().ContainSingle();
        }
    }

    [Fact]
    public async Task DetailAndList_ShowCopiesAndFlagsToTheOwnerOnly_AndBodyPartMatchesCopyMuscles()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var session = await InsertFlaggedAsync(me.UserId, LibraryVisibility.Private);
        var publicOwn = await InsertFlaggedAsync(me.UserId, LibraryVisibility.Public);

        var ownDetail = await me.Http.GetFromJsonAsync<JsonElement>($"/training/session-templates/{session.ExternalId}", Ct);
        var othersView = await other.Http.GetFromJsonAsync<JsonElement>($"/training/session-templates/{publicOwn.ExternalId}", Ct);
        var ownList = await me.Http.GetFromJsonAsync<JsonElement>(
            "/training/session-templates?owner=Mine&bodyPart=Calves&pageSize=100", Ct);
        var othersList = await other.Http.GetFromJsonAsync<JsonElement>(
            "/training/session-templates?owner=Public&bodyPart=Calves&pageSize=100", Ct);

        ownDetail.GetProperty("exerciseCopies").GetArrayLength().Should().Be(1);
        ownDetail.GetProperty("attention")[0].GetProperty("reason").GetString().Should().Be("ExerciseCopied");
        othersView.GetProperty("exerciseCopies").GetArrayLength().Should().Be(0);
        othersView.GetProperty("attention").GetArrayLength().Should().Be(0);

        var card = ownList.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetGuid() == session.ExternalId);
        card.GetProperty("bodyParts").EnumerateArray().Select(p => p.GetString()).Should().Contain("Calves");
        card.GetProperty("attention").GetArrayLength().Should().Be(1);
        card.GetProperty("exerciseCopies").GetArrayLength().Should().Be(1);

        var othersCard = othersList.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetGuid() == publicOwn.ExternalId);
        othersCard.GetProperty("attention").GetArrayLength().Should().Be(0);
        othersCard.GetProperty("exerciseCopies").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task LegacySessionDocument_WithoutTheNewFields_ReadsWithEmptyDefaults()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var session = await WorkoutFixtures.InsertSessionAsync(
            Mongo, me.UserId, LibraryVisibility.Private, standaloneExerciseIds: [Guid.NewGuid()], ct: Ct);
        await Mongo.SessionTemplates.UpdateOneAsync(
            t => t.ExternalId == session.ExternalId,
            Builders<SessionTemplate>.Update.Unset("exerciseCopies").Unset("attention"),
            cancellationToken: Ct);

        var detail = await me.Http.GetFromJsonAsync<JsonElement>($"/training/session-templates/{session.ExternalId}", Ct);

        detail.GetProperty("exerciseCopies").GetArrayLength().Should().Be(0);
        detail.GetProperty("attention").GetArrayLength().Should().Be(0);
    }
}
