using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// Real-Mongo checks for the "Used in N plans" count on the session library: the caller's plan
/// templates plus client plans, each counted once, never another coach's. The mocked collection
/// ignores filters, so the count is proven here against the real database.
/// </summary>
[Collection(TestCollection.Name)]
public class SessionTemplateUsageTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static async Task<Guid> CreateSessionAsync(HttpClient http, string visibility = "Private")
    {
        var response = await http.PostAsJsonAsync("/training/session-templates", new
        {
            Name = $"Usage session {Guid.NewGuid():N}",
            Difficulty = "Beginner",
            Visibility = visibility,
            Format = "Standard",
            Workouts = Array.Empty<object>(),
            StandaloneExercises = Array.Empty<object>(),
            WorkoutSources = Array.Empty<object>(),
            Version = 0,
        }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await ReadAsync(response);
        created.GetProperty("usedInPlanCount").GetInt32().Should().Be(0);
        return created.GetProperty("templateId").GetGuid();
    }

    private static TrainingSession LinkedSession(Guid? sourceId) => new()
    {
        SessionId = Guid.NewGuid(),
        Name = "Linked",
        Order = 1,
        SourceSessionTemplateId = sourceId,
    };

    private static List<TrainingDay> Days(params TrainingSession[] sessions) =>
        [new TrainingDay { DayOfWeek = 1, Sessions = sessions.ToList() }];

    private async Task InsertPlanAsync(Guid trainerId, params TrainingSession[] sessions) =>
        await Mongo.TrainingPlans.InsertOneAsync(new TrainingPlan
        {
            ExternalId = Guid.NewGuid(),
            ClientId = Guid.NewGuid(),
            TrainerId = trainerId,
            Name = "Usage plan",
            Weeks = [new TrainingWeek { WeekNumber = 1, Days = Days(sessions) }],
            DateCreated = DateTime.UtcNow,
        }, cancellationToken: Ct);

    private async Task InsertTemplateAsync(Guid ownerId, params TrainingSession[] sessions) =>
        await Mongo.TrainingPlanTemplates.InsertOneAsync(new TrainingPlanTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = ownerId,
            Name = "Usage template",
            Weeks = [new TrainingTemplateWeek { WeekNumber = 1, Days = Days(sessions) }],
            WeekCount = 1,
            DateCreated = DateTime.UtcNow,
        }, cancellationToken: Ct);

    private static async Task<JsonElement> GetCountCardAsync(HttpClient http, Guid templateId)
    {
        var response = await http.GetAsync("/training/session-templates?pageSize=100&owner=All", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        return (await ReadAsync(response)).GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetGuid() == templateId);
    }

    [Fact]
    public async Task List_SessionUsedByTemplatesAndPlans_CountsEachDocumentOnce()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var sessionId = await CreateSessionAsync(me.Http);

        // A plan with the session twice still counts once.
        await InsertPlanAsync(me.UserId, LinkedSession(sessionId), LinkedSession(sessionId));
        await InsertPlanAsync(me.UserId, LinkedSession(sessionId));
        await InsertTemplateAsync(me.UserId, LinkedSession(sessionId));
        await InsertTemplateAsync(me.UserId, LinkedSession(null));

        (await GetCountCardAsync(me.Http, sessionId)).GetProperty("usedInPlanCount").GetInt32().Should().Be(3);
    }

    [Fact]
    public async Task List_AnotherCoachsDocuments_AreNotCountedOnMySession()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);
        var sessionId = await CreateSessionAsync(me.Http, "Public");

        await InsertPlanAsync(other.UserId, LinkedSession(sessionId));
        await InsertTemplateAsync(other.UserId, LinkedSession(sessionId));
        await InsertPlanAsync(me.UserId, LinkedSession(sessionId));

        (await GetCountCardAsync(me.Http, sessionId)).GetProperty("usedInPlanCount").GetInt32().Should().Be(1);
        // The other coach sees the Public session with their own usage only.
        (await GetCountCardAsync(other.Http, sessionId)).GetProperty("usedInPlanCount").GetInt32().Should().Be(2);
    }

    [Fact]
    public async Task List_UnusedSession_ReturnsZero()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var sessionId = await CreateSessionAsync(me.Http);

        (await GetCountCardAsync(me.Http, sessionId)).GetProperty("usedInPlanCount").GetInt32().Should().Be(0);
    }

    [Fact]
    public async Task GetAndUpdate_UsedSession_ReturnTheCount()
    {
        var me = await TestActors.Trainer(factory).CreateAsync(Ct);
        var sessionId = await CreateSessionAsync(me.Http);
        await InsertPlanAsync(me.UserId, LinkedSession(sessionId));
        await InsertTemplateAsync(me.UserId, LinkedSession(sessionId));

        var get = await me.Http.GetAsync($"/training/session-templates/{sessionId}", Ct);
        get.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = await ReadAsync(get);
        detail.GetProperty("usedInPlanCount").GetInt32().Should().Be(2);

        var put = await me.Http.PutAsJsonAsync($"/training/session-templates/{sessionId}", new
        {
            Name = "Renamed",
            Difficulty = "Beginner",
            Visibility = "Private",
            Format = "Standard",
            Workouts = Array.Empty<object>(),
            StandaloneExercises = Array.Empty<object>(),
            WorkoutSources = Array.Empty<object>(),
            Version = detail.GetProperty("version").GetInt32(),
        }, Ct);
        put.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadAsync(put)).GetProperty("usedInPlanCount").GetInt32().Should().Be(2);
    }
}
