using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlanTemplates;

/// <summary>
/// Testcontainers integration tests (real PostgreSQL + MongoDB) for the training-plan-template
/// sharing library (#862) — the read/write/read-guarded-write visibility matrix across the three
/// guard classes (<c>GET</c>/search, <c>PUT</c>/<c>DELETE</c>, <c>copy</c>), the Trainer role
/// gate, hard-delete semantics, and server-computed <c>WeekCount</c>.
/// </summary>
[Collection(TestCollection.Name)]
public class TrainingPlanTemplateEndpointTests(FitnessApiFactory factory)
{
    private static string UniqueEmail(string tag) => $"{Guid.NewGuid():N}@training-plan-templates-{tag}.com";

    private async Task<(HttpClient Client, Guid UserId)> RegisterAsync(string role, string tag)
    {
        var client = factory.CreateClient();
        var email = UniqueEmail(tag);
        await TestHelpers.RegisterAsync(client, email, "TestPass1!", "Test", role, role);
        var (token, _) = await TestHelpers.LoginAsync(client, email, "TestPass1!");
        TestHelpers.SetBearerToken(client, token);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var user = await db.Users.FirstAsync(
            u => u.Email == email, TestContext.Current.CancellationToken);

        return (client, user.Id);
    }

    private async Task<Guid> SeedOwnerAsync(string tag)
    {
        var (_, ownerId) = await RegisterAsync("Trainer", tag);
        return ownerId;
    }

    private async Task SeedTemplateAsync(TrainingPlanTemplate template)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.TrainingPlanTemplates.InsertOneAsync(
            template, cancellationToken: TestContext.Current.CancellationToken);
    }

    private async Task<TrainingPlanTemplate?> FetchTemplateAsync(Guid externalId)
    {
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        return await mongo.TrainingPlanTemplates
            .Find(t => t.ExternalId == externalId)
            .FirstOrDefaultAsync(TestContext.Current.CancellationToken);
    }

    private static TrainingPlanTemplate BuildTemplate(
        Guid ownerId, LibraryVisibility visibility = LibraryVisibility.Private, int weekCount = 1) =>
        new TrainingPlanTemplateBuilder()
            .WithOwnerId(ownerId)
            .WithVisibility(visibility)
            .WithWeekCount(weekCount)
            .Build();

    // ── visibility matrix: GET (read-guarded read) ───────────────────────────

    [Fact]
    public async Task GetTemplate_OwnPrivate_Returns200()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-get-private");
        var template = BuildTemplate(ownerId);
        await SeedTemplateAsync(template);

        var response = await owner.GetAsync($"/training/plan-templates/{template.ExternalId}");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task GetTemplate_OtherOwnersPublic_Returns200()
    {
        var ownerId = await SeedOwnerAsync("owner-public-readable");
        var template = BuildTemplate(ownerId, LibraryVisibility.Public);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-read-public");

        var response = await caller.GetAsync($"/training/plan-templates/{template.ExternalId}");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task GetTemplate_OtherOwnersPrivate_Returns404WithNotFoundCode()
    {
        var ownerId = await SeedOwnerAsync("owner-private-hidden");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-read-private");

        var response = await caller.GetAsync($"/training/plan-templates/{template.ExternalId}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_PLAN_TEMPLATE_NOT_FOUND");
    }

    [Fact]
    public async Task GetTemplate_GenuinelyMissing_Returns404ByteIdenticalCodeToPrivateDenial()
    {
        var (caller, _) = await RegisterAsync("Trainer", "caller-missing");

        var response = await caller.GetAsync($"/training/plan-templates/{Guid.NewGuid()}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_PLAN_TEMPLATE_NOT_FOUND");
    }

    // ── visibility matrix: PUT / DELETE (write-guarded) ──────────────────────

    [Fact]
    public async Task Put_OtherOwnersPublic_Returns403NotOwned()
    {
        var ownerId = await SeedOwnerAsync("owner-public-put");
        var template = BuildTemplate(ownerId, LibraryVisibility.Public);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-put-public");

        var response = await caller.PutAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}",
            new
            {
                Name = "Hijacked",
                Weeks = new[] { new { WeekNumber = 1, Days = Array.Empty<object>() } },
                Version = template.Version
            });

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_PLAN_TEMPLATE_NOT_OWNED");
    }

    /// <summary>
    /// The load-bearing test named explicitly in issue #862: PUT on another owner's Private
    /// template with a STALE Version must still return 404, never 409 — proving the ownership
    /// denial is evaluated before any version comparison.
    /// </summary>
    [Fact]
    public async Task Put_OtherOwnersPrivate_StaleVersion_Returns404NotVersionConflict()
    {
        var ownerId = await SeedOwnerAsync("owner-private-put");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-put-private-stale");

        var response = await caller.PutAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}",
            new
            {
                Name = "Hijacked",
                Weeks = new[] { new { WeekNumber = 1, Days = Array.Empty<object>() } },
                Version = 999 // deliberately stale
            });

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_PLAN_TEMPLATE_NOT_FOUND");
    }

    [Fact]
    public async Task Put_OwnTemplate_StaleVersion_Returns409()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-put-own-stale");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var response = await owner.PutAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}",
            new
            {
                Name = "Updated",
                Weeks = new[] { new { WeekNumber = 1, Days = Array.Empty<object>() } },
                Version = 999
            });

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_PLAN_TEMPLATE_VERSION_CONFLICT");
    }

    [Fact]
    public async Task Delete_OtherOwnersPrivate_Returns404()
    {
        var ownerId = await SeedOwnerAsync("owner-private-delete");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-delete-private");

        var response = await caller.DeleteAsync($"/training/plan-templates/{template.ExternalId}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);

        var stillThere = await FetchTemplateAsync(template.ExternalId);
        stillThere.Should().NotBeNull("a denied delete must not remove the document");
    }

    [Fact]
    public async Task Delete_OwnTemplate_HardDeletes()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-delete-own");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var response = await owner.DeleteAsync($"/training/plan-templates/{template.ExternalId}");

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);

        var afterDelete = await FetchTemplateAsync(template.ExternalId);
        afterDelete.Should().BeNull("DELETE must hard-delete — no soft-delete tombstone");
    }

    // ── visibility matrix: copy (read-guarded WRITE) ─────────────────────────

    [Fact]
    public async Task Copy_OtherOwnersPublic_Returns201PrivateClone()
    {
        var ownerId = await SeedOwnerAsync("owner-public-copy");
        var template = BuildTemplate(ownerId, LibraryVisibility.Public);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-copy-public");

        var response = await caller.PostAsync($"/training/plan-templates/{template.ExternalId}/copy", null);

        response.StatusCode.Should().Be(
            HttpStatusCode.Created,
            "copy is read-guarded, not write-guarded — another owner's Public template must stay copyable");

        var body = await response.Content.ReadFromJsonAsync<TemplateSummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        body!.IsOwnedByCurrentUser.Should().BeTrue("the caller who copied the template now owns the clone");
        body.Visibility.Should().Be("Private");
        body.TemplateId.Should().NotBe(template.ExternalId, "the copy must have a fresh ExternalId");

        var sourceUntouched = await FetchTemplateAsync(template.ExternalId);
        sourceUntouched!.OwnerId.Should().Be(ownerId, "the source template must be untouched");
    }

    [Fact]
    public async Task Copy_OtherOwnersPrivate_Returns404()
    {
        var ownerId = await SeedOwnerAsync("owner-private-copy");
        var template = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(template);

        var (caller, _) = await RegisterAsync("Trainer", "caller-copy-private");

        var response = await caller.PostAsync($"/training/plan-templates/{template.ExternalId}/copy", null);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    // ── search + WeekCount ────────────────────────────────────────────────────

    [Fact]
    public async Task Search_ReturnsOwnAndPublicOnly()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-search");

        var ownPrivate = BuildTemplate(ownerId, LibraryVisibility.Private);
        await SeedTemplateAsync(ownPrivate);

        var otherOwnerId = await SeedOwnerAsync("other-owner-search");
        var otherPublic = BuildTemplate(otherOwnerId, LibraryVisibility.Public);
        await SeedTemplateAsync(otherPublic);
        var otherPrivate = BuildTemplate(otherOwnerId, LibraryVisibility.Private);
        await SeedTemplateAsync(otherPrivate);

        var response = await owner.GetAsync("/training/plan-templates?pageSize=100");
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var result = await response.Content.ReadFromJsonAsync<SearchResponseDto>(
            cancellationToken: TestContext.Current.CancellationToken);

        result.Should().NotBeNull();
        var ids = result!.Templates.Select(t => t.TemplateId).ToList();
        ids.Should().Contain(ownPrivate.ExternalId);
        ids.Should().Contain(otherPublic.ExternalId);
        ids.Should().NotContain(otherPrivate.ExternalId);
    }

    [Fact]
    public async Task Search_ByTemplateOnlyGoal_ReturnsCreatedTemplate()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-search-goal");

        var created = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Strength block",
            WeekCount = 1,
            Goal = "Strength"
        });
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdBody = await created.Content.ReadFromJsonAsync<TemplateSummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);

        var response = await owner.GetAsync("/training/plan-templates?goal=Strength&pageSize=100");
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await response.Content.ReadFromJsonAsync<SearchResponseDto>(
            cancellationToken: TestContext.Current.CancellationToken);

        result!.Templates.Select(t => t.TemplateId).Should().Contain(createdBody!.TemplateId);
        var persisted = await FetchTemplateAsync(createdBody.TemplateId);
        persisted!.Goal.Should().Be(TrainingTemplateGoal.Strength);
    }

    [Fact]
    public async Task CreateTemplate_WithWeekCount_ServerComputesWeekCount()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-create-weekcount");

        var response = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Materialized Template",
            WeekCount = 3
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<TemplateSummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.WeekCount.Should().Be(3);
    }

    [Fact]
    public async Task CreateTemplate_BothWeekCountAndWeeks_Returns400()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-create-mutex");

        var response = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Invalid Template",
            WeekCount = 2,
            Weeks = new[] { new { WeekNumber = 1, Days = Array.Empty<object>() } }
        });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    // ── create with a genuinely populated week tree ──────────────────────────

    [Fact]
    public async Task CreateTemplate_WithPopulatedWeekTree_PersistsFullShapeWithFreshIds()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-create-populated");

        var exerciseExternalId = Guid.NewGuid();

        var response = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Populated Template",
            Weeks = new[]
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
                                    Name = "Push Day",
                                    Order = 1,
                                    Workouts = Array.Empty<object>(),
                                    StandaloneExercises = new[]
                                    {
                                        new
                                        {
                                            ExerciseExternalId = exerciseExternalId,
                                            ExerciseName = "Bench Press",
                                            Order = 1
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<TemplateSummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body.Should().NotBeNull();

        var persisted = await FetchTemplateAsync(body!.TemplateId);
        persisted.Should().NotBeNull();
        persisted!.Weeks.Should().ContainSingle().Which.WeekNumber.Should().Be(1);

        var day = persisted.Weeks[0].Days.Should().ContainSingle().Subject;
        day.DayOfWeek.Should().Be(1);

        var session = day.Sessions.Should().ContainSingle().Subject;
        session.Name.Should().Be("Push Day");
        session.SessionId.Should().NotBeEmpty("the server mints a fresh SessionId when the request omits one");

        var exercise = session.StandaloneExercises.Should().ContainSingle().Subject;
        exercise.ExerciseExternalId.Should().Be(exerciseExternalId);
        exercise.ExerciseName.Should().Be("Bench Press");
        exercise.ExerciseId.Should().NotBeEmpty("the server mints a fresh ExerciseId when the request omits one");
    }

    [Fact]
    public async Task CreateTemplate_DayOfWeekOutOfRange_Returns400()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-create-dow-invalid");

        var response = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Invalid Day",
            Weeks = new[]
            {
                new
                {
                    WeekNumber = 1,
                    Days = new[] { new { DayOfWeek = 99, Sessions = Array.Empty<object>() } }
                }
            }
        });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("OUT_OF_RANGE");
    }

    [Fact]
    public async Task CreateTemplate_DuplicateOrderAcrossWorkoutsAndStandaloneExercises_Returns400()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-create-order-dup");

        var response = await owner.PostAsJsonAsync("/training/plan-templates", new
        {
            Name = "Duplicate Order",
            Weeks = new[]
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
                                    Name = "Push Day",
                                    Order = 1,
                                    Workouts = new[]
                                    {
                                        new
                                        {
                                            Order = 1,
                                            Name = "Main",
                                            Exercises = Array.Empty<object>()
                                        }
                                    },
                                    StandaloneExercises = new[]
                                    {
                                        new
                                        {
                                            ExerciseExternalId = Guid.NewGuid(),
                                            ExerciseName = "Finisher",
                                            Order = 1
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        body.Should().Contain("TRAINING_DUPLICATE_SESSION_ORDER");
    }

    // ── exercise structure round trip (#2735) ────────────────────────────────

    /// <summary>
    /// One day with an EMOM and a Tabata workout using slots (the Tabata one with a goal) and a
    /// Standard superset with a rep range.
    /// </summary>
    private static object[] StructuredWeeks(int[] slots, string goal, int supersetGroup, int repsMax)
    {
        static object Exercise(
            int order, int[]? slotList = null, string? goalText = null, int? group = null, int? max = null) =>
            new
            {
                ExerciseExternalId = Guid.NewGuid(),
                ExerciseName = "Exercise",
                Order = order,
                Slots = slotList,
                Goal = goalText,
                SupersetGroup = group,
                Sets = new[] { new { SetNumber = 1, Reps = 8, RepsMax = max } }
            };

        var session = new
        {
            Name = "Mixed",
            Order = 1,
            Workouts = new object[]
            {
                new
                {
                    Order = 1,
                    Name = "Emom",
                    Format = "EMOM",
                    FormatConfig = new { IntervalSeconds = 60, TotalRounds = 4 },
                    Exercises = new[] { Exercise(1, slots) }
                },
                new
                {
                    Order = 2,
                    Name = "Tabata",
                    Format = "Tabata",
                    FormatConfig = new { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 4 },
                    Exercises = new[] { Exercise(1, slots, goal) }
                },
                new
                {
                    Order = 3,
                    Name = "Strength",
                    Exercises = new[]
                    {
                        Exercise(1, group: supersetGroup, max: repsMax), Exercise(2, group: supersetGroup)
                    }
                }
            }
        };

        return [new { WeekNumber = 1, Days = new[] { new { DayOfWeek = 1, Sessions = new[] { session } } } }];
    }

    private static async Task AssertStructureAsync(
        HttpClient client, Guid templateId, int[] slots, string goal, int supersetGroup, int repsMax)
    {
        using var document = JsonDocument.Parse(await client.GetStringAsync(
            $"/training/plan-templates/{templateId}", TestContext.Current.CancellationToken));
        var workouts = document.RootElement.GetProperty("weeks")[0].GetProperty("days")[0]
            .GetProperty("sessions")[0].GetProperty("workouts");
        JsonElement First(int workout) => workouts[workout].GetProperty("exercises")[0];

        foreach (var slotted in new[] { First(0), First(1) })
        {
            slotted.GetProperty("slots").EnumerateArray().Select(s => s.GetInt32()).Should().Equal(slots);
        }

        First(1).GetProperty("goal").GetString().Should().Be(goal);
        workouts[2].GetProperty("exercises").EnumerateArray()
            .Select(e => e.GetProperty("supersetGroup").GetInt32()).Should().Equal(supersetGroup, supersetGroup);
        First(2).GetProperty("sets")[0].GetProperty("repsMax").GetInt32().Should().Be(repsMax);
    }

    [Fact]
    public async Task CreateThenPut_KeepsSlotsSupersetGroupGoalAndRepsMax()
    {
        var (owner, _) = await RegisterAsync("Trainer", "owner-structure");

        var created = await owner.PostAsJsonAsync(
            "/training/plan-templates",
            new { Name = "Structured", Weeks = StructuredWeeks([3, 1], "  Max reps ", 1, 10) },
            TestContext.Current.CancellationToken);

        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var templateId = (await created.Content.ReadFromJsonAsync<TemplateSummaryDto>(
            cancellationToken: TestContext.Current.CancellationToken))!.TemplateId;
        await AssertStructureAsync(owner, templateId, [1, 3], "Max reps", 1, 10);

        var stored = await FetchTemplateAsync(templateId);
        var put = await owner.PutAsJsonAsync(
            $"/training/plan-templates/{templateId}",
            new { Name = "Structured", Weeks = StructuredWeeks([2, 4], "Max distance", 2, 12), stored!.Version },
            TestContext.Current.CancellationToken);

        put.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStructureAsync(owner, templateId, [2, 4], "Max distance", 2, 12);
    }

    // ── detail: UsedByClientCount + ExerciseBodyParts ────────────────────────

    private async Task<Guid> SeedExerciseAsync(params MuscleGroup[] mainMuscles)
    {
        var externalId = Guid.NewGuid();
        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        await mongo.Exercises.InsertOneAsync(
            new Exercise
            {
                ExternalId = externalId,
                Name = $"Exercise {externalId:N}",
                MainMuscles = [.. mainMuscles],
                AlsoWorkedMuscles = [MuscleGroup.Abs]
            },
            cancellationToken: TestContext.Current.CancellationToken);
        return externalId;
    }

    [Fact]
    public async Task GetTemplate_WithClientPlanAndExercises_ReturnsUsageCountAndMainMusclesOnly()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-detail-extras");
        var standaloneExercise = await SeedExerciseAsync(MuscleGroup.Chest);
        var workoutExercise = await SeedExerciseAsync(MuscleGroup.Quadriceps, MuscleGroup.Glutes);
        var missingExercise = Guid.NewGuid();

        var template = new TrainingPlanTemplateBuilder()
            .WithOwnerId(ownerId)
            .WithSession(new TrainingSession
            {
                SessionId = Guid.NewGuid(),
                Name = "Mixed",
                Order = 1,
                StandaloneExercises =
                [
                    new SessionExercise { ExerciseId = Guid.NewGuid(), ExerciseExternalId = standaloneExercise, ExerciseName = "A", Order = 1 },
                    new SessionExercise { ExerciseId = Guid.NewGuid(), ExerciseExternalId = missingExercise, ExerciseName = "Gone", Order = 2 }
                ],
                Workouts =
                [
                    new TrainingWorkout
                    {
                        WorkoutId = Guid.NewGuid(),
                        Name = "W",
                        Order = 3,
                        Exercises =
                        [
                            new SessionExercise { ExerciseId = Guid.NewGuid(), ExerciseExternalId = workoutExercise, ExerciseName = "B", Order = 1 }
                        ]
                    }
                ]
            })
            .Build();
        await SeedTemplateAsync(template);

        var clientId = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.TrainingPlans.InsertManyAsync(
            [
                NewPlanFromTemplate(ownerId, clientId, template.ExternalId),
                NewPlanFromTemplate(ownerId, clientId, template.ExternalId),
                NewPlanFromTemplate(ownerId, Guid.NewGuid(), template.ExternalId),
                NewPlanFromTemplate(Guid.NewGuid(), Guid.NewGuid(), template.ExternalId)
            ], cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await owner.GetAsync(
            $"/training/plan-templates/{template.ExternalId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<DetailExtrasDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.UsedByClientCount.Should().Be(2, "two distinct clients of the caller; other trainers' plans do not count");
        body.ExerciseBodyParts.Should().HaveCount(2, "missing exercises are absent");
        body.ExerciseBodyParts[standaloneExercise].Should().Equal("Chest");
        body.ExerciseBodyParts[workoutExercise].Should().BeEquivalentTo("Quadriceps", "Glutes");
    }

    [Fact]
    public async Task Put_OwnTemplate_ResponseCarriesUsageCountAndBodyParts()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-put-extras");
        var exerciseId = await SeedExerciseAsync(MuscleGroup.Back);
        var template = BuildTemplate(ownerId);
        await SeedTemplateAsync(template);

        using (var scope = factory.Services.CreateScope())
        {
            var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
            await mongo.TrainingPlans.InsertOneAsync(
                NewPlanFromTemplate(ownerId, Guid.NewGuid(), template.ExternalId),
                cancellationToken: TestContext.Current.CancellationToken);
        }

        var response = await owner.PutAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}",
            new
            {
                Name = "Updated",
                Weeks = new[]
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
                                        Name = "Pull",
                                        Order = 1,
                                        Workouts = Array.Empty<object>(),
                                        StandaloneExercises = new[]
                                        {
                                            new { ExerciseExternalId = exerciseId, ExerciseName = "Row", Order = 1 }
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                Version = template.Version
            },
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<DetailExtrasDto>(
            cancellationToken: TestContext.Current.CancellationToken);
        body!.UsedByClientCount.Should().Be(1);
        body.ExerciseBodyParts[exerciseId].Should().Equal("Back");
    }

    [Fact]
    public async Task Put_OwnTemplate_StoresTrimmedWeekAndDayNotes_BlankAsNone()
    {
        var (owner, ownerId) = await RegisterAsync("Trainer", "owner-put-notes");
        var template = BuildTemplate(ownerId);
        await SeedTemplateAsync(template);

        var response = await owner.PutAsJsonAsync(
            $"/training/plan-templates/{template.ExternalId}",
            new
            {
                Name = "Updated",
                Weeks = new[]
                {
                    new
                    {
                        WeekNumber = 1,
                        Note = "  Deload week  ",
                        Days = new[]
                        {
                            new { DayOfWeek = 1, Note = " Walk only " },
                            new { DayOfWeek = 2, Note = "   " }
                        }
                    }
                },
                Version = template.Version
            },
            TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await FetchTemplateAsync(template.ExternalId);
        stored!.Weeks[0].Note.Should().Be("Deload week");
        stored.Weeks[0].Days.Single(d => d.DayOfWeek == 1).Note.Should().Be("Walk only");
        stored.Weeks[0].Days.Single(d => d.DayOfWeek == 2).Note.Should().BeNull();
    }

    private static TrainingPlan NewPlanFromTemplate(Guid trainerId, Guid clientId, Guid templateId) => new()
    {
        ExternalId = Guid.NewGuid(),
        ClientId = clientId,
        TrainerId = trainerId,
        Name = "Plan",
        Status = TrainingPlanStatus.Active,
        SourceTemplateId = templateId,
        DateCreated = DateTime.UtcNow
    };

    private sealed class DetailExtrasDto
    {
        public int UsedByClientCount { get; set; }
        public Dictionary<Guid, List<string>> ExerciseBodyParts { get; set; } = [];
    }

    private sealed class TemplateSummaryDto
    {
        public Guid TemplateId { get; set; }
        public bool IsOwnedByCurrentUser { get; set; }
        public string Visibility { get; set; } = string.Empty;
        public int WeekCount { get; set; }
    }

    private sealed class SearchResponseDto
    {
        public List<TemplateSummaryDto> Templates { get; set; } = [];
    }
}
