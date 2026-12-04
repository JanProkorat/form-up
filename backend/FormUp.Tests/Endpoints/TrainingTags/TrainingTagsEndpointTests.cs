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
/// Integration tests for the coach-private training tags: the CRUD slice under
/// <c>/trainer/training-tags</c>, <c>PUT /trainer/exercises/{ExerciseId}/tags</c>, and the tags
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
    public async Task Create_ValidRequest_Returns201AndPersistsTrimmedTag()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PostAsJsonAsync("/trainer/training-tags", new { Name = "  Mobility  " }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadFromJsonAsync<TrainingTagDto>(JsonOptions, Ct);
        body!.Name.Should().Be("Mobility");

        var persisted = await Mongo.TrainingTags.Find(t => t.ExternalId == body.Id).FirstOrDefaultAsync(Ct);
        persisted.OwnerUserId.Should().Be(coach.UserId);
        persisted.NormalizedName.Should().Be("mobility");
    }

    [Fact]
    public async Task Create_DuplicateNameCaseVariant_Returns409WithCode()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        await CreateTagAsync(coach.Http, "Warm-up");

        var response = await coach.Http.PostAsJsonAsync("/trainer/training-tags", new { Name = " WARM-UP " }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("TRAINING_TAG_NAME_ALREADY_EXISTS");
    }

    [Fact]
    public async Task Create_SameNameForDifferentCoaches_BothSucceed()
    {
        var first = await TestActors.Trainer(factory).CreateAsync(Ct);
        var second = await TestActors.Trainer(factory).CreateAsync(Ct);

        await CreateTagAsync(first.Http, "Shared Name");
        var response = await second.Http.PostAsJsonAsync("/trainer/training-tags", new { Name = "Shared Name" }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_BlankName_Returns400(string name)
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await coach.Http.PostAsJsonAsync("/trainer/training-tags", new { Name = name }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Get_ReturnsOnlyOwnTagsOrderedByName()
    {
        var first = await TestActors.Trainer(factory).CreateAsync(Ct);
        await CreateTagAsync(first.Http, "Not Mine");
        var second = await TestActors.Trainer(factory).CreateAsync(Ct);
        await CreateTagAsync(second.Http, "beta");
        await CreateTagAsync(second.Http, "Alpha");

        var response = await second.Http.GetAsync("/trainer/training-tags", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<TagListDto>(JsonOptions, Ct);
        body!.Tags.Select(t => t.Name).Should().Equal("Alpha", "beta");
    }

    [Fact]
    public async Task Update_Rename_Returns200AndKeepsTheId()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(coach.Http, "Old");

        var response = await coach.Http.PutAsJsonAsync($"/trainer/training-tags/{tagId}", new { Name = "New" }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<TrainingTagDto>(JsonOptions, Ct);
        body!.Id.Should().Be(tagId);
        body.Name.Should().Be("New");
    }

    [Fact]
    public async Task Update_RenameToExistingName_Returns409()
    {
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        await CreateTagAsync(coach.Http, "Taken");
        var otherTagId = await CreateTagAsync(coach.Http, "Free");

        var response = await coach.Http.PutAsJsonAsync($"/trainer/training-tags/{otherTagId}", new { Name = "taken" }, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("TRAINING_TAG_NAME_ALREADY_EXISTS");
    }

    [Fact]
    public async Task Update_OtherCoachsOrUnknownTag_Returns404WithCode()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(owner.Http, "Owned");
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);

        var foreign = await other.Http.PutAsJsonAsync($"/trainer/training-tags/{tagId}", new { Name = "Hijacked" }, Ct);
        var unknown = await other.Http.PutAsJsonAsync($"/trainer/training-tags/{Guid.NewGuid()}", new { Name = "X" }, Ct);

        foreign.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await foreign.Content.ReadAsStringAsync(Ct)).Should().Contain("TRAINING_TAG_NOT_FOUND");
        unknown.StatusCode.Should().Be(HttpStatusCode.NotFound);

        var untouched = await Mongo.TrainingTags.Find(t => t.ExternalId == tagId).FirstAsync(Ct);
        untouched.Name.Should().Be("Owned");
    }

    [Fact]
    public async Task Delete_OtherCoachsTag_Returns404AndLeavesTheTag()
    {
        var owner = await TestActors.Trainer(factory).CreateAsync(Ct);
        var tagId = await CreateTagAsync(owner.Http, "Owned");
        var other = await TestActors.Trainer(factory).CreateAsync(Ct);

        var response = await other.Http.DeleteAsync($"/trainer/training-tags/{tagId}", Ct);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Mongo.TrainingTags.CountDocumentsAsync(t => t.ExternalId == tagId, cancellationToken: Ct)).Should().Be(1);
    }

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

        var delete = await coach.Http.DeleteAsync($"/trainer/training-tags/{doomedTagId}", Ct);

        delete.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var assignment = await Mongo.TrainingTagAssignments
            .Find(a => a.OwnerUserId == coach.UserId && a.ExerciseExternalId == exercise.ExternalId)
            .FirstAsync(Ct);
        assignment.TagIds.Should().Equal(keptTagId);

        var detail = await GetExerciseAsync(coach.Http, exercise.ExternalId);
        detail.Tags.Select(t => t.Name).Should().Equal("Kept");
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
        (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("TRAINING_TAG_NOT_FOUND");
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
        var response = await http.PostAsJsonAsync("/trainer/training-tags", new { Name = name }, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Created);

        return (await response.Content.ReadFromJsonAsync<TrainingTagDto>(JsonOptions, Ct))!.Id;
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
        public List<TrainingTagDto> Tags { get; set; } = [];
    }

    private sealed class ReplaceResultDto
    {
        public Guid ExerciseId { get; set; }

        public List<TrainingTagDto> Tags { get; set; } = [];
    }
}
