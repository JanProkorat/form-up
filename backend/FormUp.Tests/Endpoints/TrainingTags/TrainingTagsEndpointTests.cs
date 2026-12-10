using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Features.Exercises.SearchExercises;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Endpoints.Exercises;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingTags;

/// <summary>
/// Integration tests for tagging exercises with the coach's food tags:
/// <c>PUT /trainer/exercises/{ExerciseId}/tags</c>, and the tags
/// the exercise reads return and filter on. Real MongoDB — the owner scoping and the search tag
/// gate are filter behaviour a mocked collection would never evaluate.
/// </summary>
[Collection(TestCollection.Shard4)]
public class TrainingTagsEndpointTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private IMongoContext Mongo => factory.Services.GetRequiredService<IMongoContext>();

    [Fact]
    public async Task Delete_AssignedTag_PullsItFromAssignmentsAndExerciseReads()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var keptTagId = await CreateTagAsync(coach.Http, "Kept");
        var doomedTagId = await CreateTagAsync(coach.Http, "Doomed");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId);
        (await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags", new { TagIds = new[] { keptTagId, doomedTagId } }, Ct))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        var delete = await coach.Http.DeleteAsync($"/trainer/food-tags/{doomedTagId}", Ct);

        delete.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var assignment = await Mongo.TrainingTagAssignments
            .Find(a => a.OwnerUserId == coach.UserId && a.ExerciseExternalId == exercise.ExternalId)
            .FirstAsync(Ct);
        assignment.TagIds.Should().Equal(keptTagId);

        var detail = await GetExerciseAsync(coach.Http, exercise.ExternalId);
        detail.Tags.Select(t => t.Name).Should().Equal("Kept");
    }

    [Fact]
    public async Task CreateTag_DualRoleCoachWhoDroppedNutritionist_StillCreatesAndTagsAnExercise()
    {
        var coach = await TestActors.Professional(factory, UserRole.Trainer, UserRole.Nutritionist).CreateAsync(Ct);
        (await coach.Http.DeleteAsync("/users/me/roles/Nutritionist", Ct)).StatusCode.Should().Be(HttpStatusCode.OK);
        var exercise = await InsertExerciseAsync(ExerciseVisibility.System, null);

        var tagId = await CreateTagAsync(coach.Http, "Still allowed");
        await TagAsync(coach.Http, exercise.ExternalId, tagId);

        (await GetExerciseAsync(coach.Http, exercise.ExternalId)).Tags.Select(t => t.Name)
            .Should().Equal("Still allowed");
    }

    [Fact]
    public async Task GetExerciseAndSearch_LeftoverUnknownTagIdInAssignment_AreIgnored()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(coach.Http, "Real");
        var staleTagId = Guid.NewGuid();
        var exercise = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId);
        await Mongo.TrainingTagAssignments.InsertOneAsync(
            new TrainingTagAssignment
            {
                OwnerUserId = coach.UserId,
                ExerciseExternalId = exercise.ExternalId,
                TagIds = [staleTagId, tagId],
                DateCreated = DateTime.UtcNow,
            },
            cancellationToken: Ct);

        var detail = await GetExerciseAsync(coach.Http, exercise.ExternalId);
        var byStale = await SearchAsync(coach.Http, $"tagIds={Guid.NewGuid()}");

        detail.Tags.Select(t => t.Name).Should().Equal("Real");
        byStale.Exercises.Should().BeEmpty();
    }

    [Fact]
    public async Task Replace_OwnTags_Returns200AndGetExerciseShowsThem()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagB = await CreateTagAsync(coach.Http, "B tag");
        var tagA = await CreateTagAsync(coach.Http, "A tag");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId);

        var response = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags", new { TagIds = new[] { tagB, tagA, tagB } }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<ReplaceResultDto>(JsonOptions, Ct);
        body!.ExerciseId.Should().Be(exercise.ExternalId);
        body.Tags.Select(t => t.Name).Should().Equal("A tag", "B tag");

        (await GetExerciseAsync(coach.Http, exercise.ExternalId)).Tags.Select(t => t.Name)
            .Should().Equal("A tag", "B tag");

        var cleared = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags", new { TagIds = Array.Empty<Guid>() }, Ct);
        cleared.StatusCode.Should().Be(HttpStatusCode.OK);
        (await GetExerciseAsync(coach.Http, exercise.ExternalId)).Tags.Should().BeEmpty();
    }

    [Fact]
    public async Task Replace_ForeignTag_Returns404WithCodeAndWritesNothing()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var foreignTag = await CreateTagAsync(owner.Http, "Foreign");
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var ownTag = await CreateTagAsync(coach.Http, "Own");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.System, null);

        var response = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags", new { TagIds = new[] { ownTag, foreignTag } }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("FOOD_TAG_NOT_FOUND");
        (await Mongo.TrainingTagAssignments.CountDocumentsAsync(
            a => a.OwnerUserId == coach.UserId, cancellationToken: Ct)).Should().Be(0);
    }

    [Theory]
    [InlineData(ExerciseVisibility.System, null, true, HttpStatusCode.OK)]
    [InlineData(ExerciseVisibility.Shared, "other", true, HttpStatusCode.OK)]
    [InlineData(ExerciseVisibility.Mine, "self", true, HttpStatusCode.OK)]
    [InlineData(ExerciseVisibility.Mine, "other", true, HttpStatusCode.NotFound)]
    [InlineData(ExerciseVisibility.Shared, "self", false, HttpStatusCode.NotFound)]
    public async Task Replace_ExerciseVisibility_DecidesWhetherItCanBeTagged(
        ExerciseVisibility visibility, string? owner, bool isActive, HttpStatusCode expected)
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(coach.Http, "Tag");
        Guid? trainerId = owner switch
        {
            "self" => coach.UserId,
            "other" => Guid.NewGuid(),
            _ => null,
        };
        var exercise = await InsertExerciseAsync(visibility, trainerId, isActive);

        var response = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags", new { TagIds = new[] { tagId } }, Ct);

        response.StatusCode.Should().Be(expected);
    }

    [Fact]
    public async Task Replace_MissingExercise_Returns404()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{Guid.NewGuid()}/tags", new { TagIds = Array.Empty<Guid>() }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Replace_MoreThanTwentyTags_Returns400()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var exercise = await InsertExerciseAsync(ExerciseVisibility.System, null);

        var response = await coach.Http.PutAsJsonAsync(
            $"/trainer/exercises/{exercise.ExternalId}/tags",
            new { TagIds = Enumerable.Range(0, 21).Select(_ => Guid.NewGuid()).ToArray() }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task GetExercise_OtherCoachTaggedIt_ShowsOnlyTheCallersTags()
    {
        var coachA = await TestActors.Trainer(factory).CreateAsync(Ct);
        var coachB = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagA = await CreateTagAsync(coachA.Http, "Coach A tag");
        var tagB = await CreateTagAsync(coachB.Http, "Coach B tag");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.System, null);
        await TagAsync(coachA.Http, exercise.ExternalId, tagA);
        await TagAsync(coachB.Http, exercise.ExternalId, tagB);

        var seenByB = await GetExerciseAsync(coachB.Http, exercise.ExternalId);
        var searchByB = await SearchAsync(coachB.Http, $"tagIds={tagB}&tagIds={tagA}");

        seenByB.Tags.Select(t => t.Name).Should().Equal("Coach B tag");
        searchByB.Exercises.Should().ContainSingle(e => e.ExerciseId == exercise.ExternalId)
            .Which.Tags.Select(t => t.Name).Should().Equal("Coach B tag");
    }

    [Fact]
    public async Task Search_ByTagIds_MatchesAnyTagAndPagesWithCorrectTotalCount()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagOne = await CreateTagAsync(coach.Http, "One");
        var tagTwo = await CreateTagAsync(coach.Http, "Two");
        var untaggedTagId = await CreateTagAsync(coach.Http, "Unused");
        var first = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId, name: "Tagged 1");
        var second = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId, name: "Tagged 2");
        var third = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId, name: "Tagged 3");
        await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId, name: "Not tagged");
        await TagAsync(coach.Http, first.ExternalId, tagOne);
        await TagAsync(coach.Http, second.ExternalId, tagTwo);
        await TagAsync(coach.Http, third.ExternalId, tagOne, tagTwo);

        var pageOne = await SearchAsync(coach.Http, $"tagIds={tagOne}&tagIds={tagTwo}&pageSize=2&page=1");
        var pageTwo = await SearchAsync(coach.Http, $"tagIds={tagOne}&tagIds={tagTwo}&pageSize=2&page=2");
        var onlyUnused = await SearchAsync(coach.Http, $"tagIds={untaggedTagId}");

        pageOne.TotalCount.Should().Be(3);
        pageOne.Exercises.Select(e => e.RawName).Should().Equal("Tagged 1", "Tagged 2");
        pageTwo.TotalCount.Should().Be(3);
        pageTwo.Exercises.Select(e => e.RawName).Should().Equal("Tagged 3");
        onlyUnused.TotalCount.Should().Be(0);
        onlyUnused.Exercises.Should().BeEmpty("a tag with no assigned exercise matches nothing, not everything");
    }

    [Fact]
    public async Task Search_WithForeignOrUnknownTagIds_Returns200EmptyPageWithZeroTotal()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var foreignTag = await CreateTagAsync(owner.Http, "Owner only");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.System, null);
        await TagAsync(owner.Http, exercise.ExternalId, foreignTag);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.GetAsync(
            $"/exercises/search?tagIds={foreignTag}&tagIds={Guid.NewGuid()}", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        response.Headers.GetValues("X-Total-Count").Should().Equal("0");
        var body = await response.Content.ReadFromJsonAsync<SearchExercisesResponse>(JsonOptions, Ct);
        body!.Exercises.Should().BeEmpty();
    }

    [Fact]
    public async Task Search_TagIdsOverLimitOrEmptyGuid_Returns400()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tooMany = string.Join('&', Enumerable.Range(0, 21).Select(_ => $"tagIds={Guid.NewGuid()}"));

        var overLimit = await coach.Http.GetAsync($"/exercises/search?{tooMany}", Ct);
        var emptyGuid = await coach.Http.GetAsync($"/exercises/search?tagIds={Guid.Empty}", Ct);

        overLimit.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        emptyGuid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task GetCustomExercises_ReturnsTheCallersTags()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(coach.Http, "Custom tag");
        var exercise = await InsertExerciseAsync(ExerciseVisibility.Mine, coach.UserId);
        await TagAsync(coach.Http, exercise.ExternalId, tagId);

        var response = await coach.Http.GetAsync("/exercises/custom", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<SearchExercisesResponse>(JsonOptions, Ct);
        body!.Exercises.Should().ContainSingle().Which.Tags.Select(t => t.Name).Should().Equal("Custom tag");
    }

    private async Task<Exercise> InsertExerciseAsync(
        ExerciseVisibility visibility, Guid? trainerId, bool isActive = true, string? name = null)
    {
        var exercise = ExerciseTestHelpers.CreateExercise(
            name: name ?? $"Exercise {Guid.NewGuid():N}", visibility: visibility, trainerId: trainerId, isActive: isActive);
        await Mongo.Exercises.InsertOneAsync(exercise, cancellationToken: Ct);

        return exercise;
    }

    private static async Task<Guid> CreateTagAsync(HttpClient http, string name)
    {
        var response = await http.PostAsJsonAsync("/trainer/food-tags", new { Name = name, ColorHex = "#3b82f6" }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);

        return (await response.Content.ReadFromJsonAsync<FoodTagDto>(JsonOptions, Ct))!.TagId;
    }

    private static async Task TagAsync(HttpClient http, Guid exerciseId, params Guid[] tagIds)
    {
        var response = await http.PutAsJsonAsync($"/trainer/exercises/{exerciseId}/tags", new { TagIds = tagIds }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static async Task<ExerciseDetail> GetExerciseAsync(HttpClient http, Guid exerciseId)
    {
        var response = await http.GetAsync($"/exercises/{exerciseId}", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        return (await response.Content.ReadFromJsonAsync<ExerciseDetail>(JsonOptions, Ct))!;
    }

    private static async Task<SearchExercisesResponse> SearchAsync(HttpClient http, string query)
    {
        var response = await http.GetAsync($"/exercises/search?{query}", Ct);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        return (await response.Content.ReadFromJsonAsync<SearchExercisesResponse>(JsonOptions, Ct))!;
    }

    private sealed class TagListDto
    {
        public List<FoodTagDto> Tags { get; set; } = [];
    }

    private sealed class ReplaceResultDto
    {
        public Guid ExerciseId { get; set; }

        public List<FoodTagDto> Tags { get; set; } = [];
    }
}
