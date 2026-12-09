using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlanTemplates;

/// <summary>
/// Real-Mongo checks that a plan session keeps its link to the library session it was copied from
/// (<c>SourceSessionTemplateId</c>) through update, instantiate, copy and save-from-plan, and that
/// deleting the library session leaves the link and the documents readable.
/// </summary>
[Collection(TestCollection.Name)]
public class SessionSourceLinkTests(FitnessApiFactory factory)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

    private static object[] StandaloneExercise() =>
    [
        new
        {
            ExerciseExternalId = Guid.NewGuid(),
            ExerciseName = "Bench press",
            Order = 1,
            Sets = new[] { new { SetNumber = 1, Reps = 5 } },
        },
    ];

    private static object TemplateWeeks(Guid? sourceId) => new[]
    {
        new
        {
            WeekNumber = 1,
            Days = new[]
            {
                new
                {
                    DayOfWeek = 1,
                    Sessions = new[]
                    {
                        new
                        {
                            Name = "Linked session",
                            Order = 1,
                            SourceSessionTemplateId = sourceId,
                            Workouts = Array.Empty<object>(),
                            StandaloneExercises = StandaloneExercise(),
                        },
                    },
                },
            },
        },
    };

    private static async Task<Guid> CreateTemplateAsync(HttpClient http, Guid? sourceId)
    {
        var response = await http.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = $"Link template {Guid.NewGuid():N}",
            Weeks = TemplateWeeks(sourceId),
        }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await ReadAsync(response)).GetProperty("templateId").GetGuid();
    }

    private async Task<Guid?> StoredTemplateLinkAsync(Guid templateId)
    {
        var template = await Mongo.TrainingPlanTemplates.Find(t => t.ExternalId == templateId).SingleAsync(Ct);
        return template.Weeks.Single().Days.Single().Sessions.Single().SourceSessionTemplateId;
    }

    private async Task<Guid?> StoredPlanLinkAsync(Guid planId)
    {
        var plan = await Mongo.TrainingPlans.Find(p => p.ExternalId == planId).SingleAsync(Ct);
        return plan.Weeks.Single().Days.Single(day => day.Sessions.Count > 0).Sessions.Single().SourceSessionTemplateId;
    }

    [Fact]
    public async Task TemplateCreateAndUpdate_AcceptAndStoreTheLink()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var firstSource = Guid.NewGuid();
        var secondSource = Guid.NewGuid();

        var templateId = await CreateTemplateAsync(trainer.Http, firstSource);
        (await StoredTemplateLinkAsync(templateId)).Should().Be(firstSource);

        var put = await trainer.Http.PutAsJsonAsync($"/training/plan-templates/{templateId}", new
        {
            Name = "Updated",
            Weeks = TemplateWeeks(secondSource),
            Version = 1,
        }, Ct);

        put.StatusCode.Should().Be(HttpStatusCode.OK);
        (await StoredTemplateLinkAsync(templateId)).Should().Be(secondSource);
    }

    [Fact]
    public async Task Instantiate_KeepsTheLinkOnTheClientPlan_AndPlanUpdateAcceptsIt()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, trainer, client).CreateAsync(Ct);
        var sourceId = Guid.NewGuid();
        var templateId = await CreateTemplateAsync(trainer.Http, sourceId);

        var instantiate = await trainer.Http.PostAsJsonAsync($"/training/plan-templates/{templateId}/instantiate", new
        {
            ClientId = client.PublicId,
            Name = "From template",
        }, Ct);
        instantiate.StatusCode.Should().Be(HttpStatusCode.Created);
        var planId = (await ReadAsync(instantiate)).GetProperty("planId").GetGuid();

        (await StoredPlanLinkAsync(planId)).Should().Be(sourceId);

        var replacementSource = Guid.NewGuid();
        var planBefore = await Mongo.TrainingPlans.Find(p => p.ExternalId == planId).SingleAsync(Ct);
        var put = await trainer.Http.PutAsJsonAsync($"/training/plans/{planId}", new
        {
            Name = "From template",
            Version = planBefore.Version,
            Weeks = new[]
            {
                new
                {
                    WeekNumber = 1,
                    Sessions = new[]
                    {
                        new
                        {
                            DayOfWeek = 1,
                            Name = "Linked session",
                            Order = 1,
                            SourceSessionTemplateId = replacementSource,
                            Workouts = Array.Empty<object>(),
                            StandaloneExercises = StandaloneExercise(),
                        },
                    },
                },
            },
        }, Ct);

        put.StatusCode.Should().Be(HttpStatusCode.OK);
        (await StoredPlanLinkAsync(planId)).Should().Be(replacementSource);
    }

    [Fact]
    public async Task TemplateCopy_KeepsTheLink()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var sourceId = Guid.NewGuid();
        var templateId = await CreateTemplateAsync(trainer.Http, sourceId);

        var copy = await trainer.Http.PostAsJsonAsync($"/training/plan-templates/{templateId}/copy", new { }, Ct);

        copy.StatusCode.Should().Be(HttpStatusCode.Created);
        var copyId = (await ReadAsync(copy)).GetProperty("templateId").GetGuid();
        copyId.Should().NotBe(templateId);
        (await StoredTemplateLinkAsync(copyId)).Should().Be(sourceId);
    }

    [Fact]
    public async Task SaveTemplateFromPlan_KeepsTheLink()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var client = await TestActors.Client(factory).CreateAsync(Ct);
        await TestActors.Link(factory, trainer, client).CreateAsync(Ct);
        var sourceId = Guid.NewGuid();
        var planId = Guid.NewGuid();
        await Mongo.TrainingPlans.InsertOneAsync(new TrainingPlan
        {
            ExternalId = planId,
            ClientId = client.UserId,
            TrainerId = trainer.UserId,
            Name = "Source plan",
            Weeks =
            [
                new TrainingWeek
                {
                    WeekNumber = 1,
                    Days =
                    [
                        new TrainingDay
                        {
                            DayOfWeek = 1,
                            Sessions =
                            [
                                new TrainingSession
                                {
                                    SessionId = Guid.NewGuid(),
                                    Name = "Linked session",
                                    Order = 1,
                                    SourceSessionTemplateId = sourceId,
                                },
                            ],
                        },
                    ],
                },
            ],
            DateCreated = DateTime.UtcNow,
        }, cancellationToken: Ct);

        var response = await trainer.Http.PostAsJsonAsync("/training/plan-templates/from-plan", new
        {
            PlanId = planId,
            Name = "Saved template",
        }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var templateId = (await ReadAsync(response)).GetProperty("templateId").GetGuid();
        (await StoredTemplateLinkAsync(templateId)).Should().Be(sourceId);
    }

    [Fact]
    public async Task DeletingTheLibrarySession_LeavesLinkAndPlanTemplateReadable()
    {
        var trainer = await TestActors.Trainer(factory).CreateAsync(Ct);
        var create = await trainer.Http.PostAsJsonAsync("/training/session-templates", new
        {
            Name = $"Doomed session {Guid.NewGuid():N}",
            Difficulty = "Beginner",
            Visibility = "Private",
            Format = "Standard",
            Workouts = Array.Empty<object>(),
            StandaloneExercises = Array.Empty<object>(),
            WorkoutSources = Array.Empty<object>(),
            Version = 0,
        }, Ct);
        create.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await ReadAsync(create);
        var sessionId = created.GetProperty("templateId").GetGuid();
        var templateId = await CreateTemplateAsync(trainer.Http, sessionId);

        var delete = await trainer.Http.DeleteAsync(
            $"/training/session-templates/{sessionId}?version={created.GetProperty("version").GetInt32()}", Ct);
        delete.IsSuccessStatusCode.Should().BeTrue();

        var get = await trainer.Http.GetAsync($"/training/plan-templates/{templateId}", Ct);
        get.StatusCode.Should().Be(HttpStatusCode.OK);
        (await StoredTemplateLinkAsync(templateId)).Should().Be(sessionId);
    }
}
