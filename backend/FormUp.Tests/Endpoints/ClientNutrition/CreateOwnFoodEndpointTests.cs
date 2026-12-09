using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.ClientNutrition.AddOffPlanFood;
using FormUp.Application.Features.ClientNutrition.CreateOwnFood;
using FormUp.Application.Features.Foods.Shared;
using FormUp.Application.Features.Foods.UpdateFood;
using FormUp.Application.Features.Foods.SearchFoods;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.ClientNutrition;

/// <summary>
/// Integration tests (real MongoDB) for <c>POST /client/nutrition/foods</c> and for who may log, read and
/// search a client's own food.
/// </summary>
[Collection(TestCollection.Shard4)]
public class CreateOwnFoodEndpointTests(FitnessApiFactory factory)
{
    private static readonly DateTime Start = ClientNutritionFixtures.CurrentWeekMondayUtc();

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private static CreateOwnFoodRequest GranolaRequest() => new()
    {
        Name = $"Granola {Guid.NewGuid():N}",
        AmountGrams = 150,
        Kcal = 250,
        Protein = 7.3m,
        Carbs = 31.1m,
        Fat = 9.9m,
        Fiber = 2.2m,
    };

    private static async Task<CreateOwnFoodResponse> CreateAsync(Actor client, CreateOwnFoodRequest request)
    {
        var response = await client.Http.PostAsJsonAsync("/client/nutrition/foods", request, TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        return (await response.Content.ReadFromJsonAsync<CreateOwnFoodResponse>(Json, TestContext.Current.CancellationToken))!;
    }

    private Task InsertActivePlanAsync(Actor client) =>
        ClientNutritionFixtures.InsertPlanAsync(factory, client.UserId, NutritionPlanStatus.Active, Start, null, null,
            ClientNutritionFixtures.Week(1, WeekStatus.Published, ClientNutritionFixtures.MealWithFoods(MealKind.Lunch)));

    private static Task<HttpResponseMessage> LogAsync(Actor client, Guid foodId, decimal grams) =>
        client.Http.PostAsJsonAsync("/client/nutrition/log/off-plan-foods",
            new AddOffPlanFoodRequest { FoodExternalId = foodId, AmountGrams = grams },
            TestContext.Current.CancellationToken);

    private static Task<HttpResponseMessage> GetFoodAsync(Actor caller, Guid foodId) =>
        caller.Http.GetAsync($"/foods/{foodId}", TestContext.Current.CancellationToken);

    private static async Task<List<Guid>> SearchIdsAsync(Actor caller, string name)
    {
        var response = await caller.Http.GetAsync(
            $"/foods/search?query={Uri.EscapeDataString(name)}", TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = (await response.Content.ReadFromJsonAsync<SearchFoodsResponse>(Json, TestContext.Current.CancellationToken))!;
        return body.Foods.Select(f => f.FoodId).ToList();
    }

    [Fact]
    public async Task Create_ThenLogSameAmount_ReproducesTypedValuesExactly()
    {
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        await InsertActivePlanAsync(client);
        var request = GranolaRequest();

        var created = await CreateAsync(client, request);

        created.Name.Should().Be(request.Name);
        created.AmountGrams.Should().Be(150);
        created.NutrientValue.Fiber.Should().NotBeNull();

        var response = await LogAsync(client, created.FoodId, 150);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var entry = (await response.Content.ReadFromJsonAsync<AddOffPlanFoodResponse>(Json, TestContext.Current.CancellationToken))!;
        entry.Kcal.Should().Be(250);
        entry.Protein.Should().Be(7.3m);
        entry.Carbs.Should().Be(31.1m);
        entry.Fat.Should().Be(9.9m);
        entry.Fiber.Should().Be(2.2m);
    }

    [Fact]
    public async Task Create_StoresClientOwnedFoodWithoutCoachOwner()
    {
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);

        var created = await CreateAsync(client, GranolaRequest());

        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();
        var stored = await mongo.Foods.Find(f => f.ExternalId == created.FoodId).SingleAsync(TestContext.Current.CancellationToken);
        stored.Visibility.Should().Be(FoodVisibility.ClientOwned);
        stored.ClientId.Should().Be(client.UserId);
        stored.NutritionistId.Should().BeNull();
        stored.Category.Should().Be(FoodCategory.Other);
    }

    [Fact]
    public async Task Create_InvalidAmount_Returns400()
    {
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        var request = GranolaRequest();
        request.AmountGrams = 0;

        var response = await client.Http.PostAsJsonAsync("/client/nutrition/foods", request, TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Owner_CanGetAndSearchOwnFood_IsNotSystem()
    {
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        var request = GranolaRequest();
        var created = await CreateAsync(client, request);

        var response = await GetFoodAsync(client, created.FoodId);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var food = (await response.Content.ReadFromJsonAsync<FoodSummary>(Json, TestContext.Current.CancellationToken))!;
        food.Visibility.Should().Be(FoodVisibility.ClientOwned);
        food.IsSystem.Should().BeFalse();
        (await SearchIdsAsync(client, request.Name)).Should().Contain(created.FoodId);
    }

    [Fact]
    public async Task OtherClient_CannotLogGetOrSearchTheFood()
    {
        var owner = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        var other = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        await InsertActivePlanAsync(other);
        var request = GranolaRequest();
        var created = await CreateAsync(owner, request);

        (await LogAsync(other, created.FoodId, 100)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await GetFoodAsync(other, created.FoodId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await SearchIdsAsync(other, request.Name)).Should().NotContain(created.FoodId);
    }

    [Fact]
    public async Task LinkedNutritionist_WithNutritionCapability_CanGetTheFood()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(TestContext.Current.CancellationToken);
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        await TestActors.Link(factory, coach, client).AsRole(UserRole.Nutritionist).CreateAsync(TestContext.Current.CancellationToken);
        var created = await CreateAsync(client, GranolaRequest());

        (await GetFoodAsync(coach, created.FoodId)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task LinkedNutritionist_WithoutNutritionCapability_GetsNotFound()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(TestContext.Current.CancellationToken);
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        await TestActors.Link(factory, coach, client).AsRole(UserRole.Nutritionist).CanViewNutritionPlans(false)
            .CreateAsync(TestContext.Current.CancellationToken);
        var created = await CreateAsync(client, GranolaRequest());

        (await GetFoodAsync(coach, created.FoodId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task UnlinkedNutritionist_GetsNotFound_AndSearchHidesTheFood()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync(TestContext.Current.CancellationToken);
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        var request = GranolaRequest();
        var created = await CreateAsync(client, request);

        (await GetFoodAsync(coach, created.FoodId)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await SearchIdsAsync(coach, request.Name)).Should().NotContain(created.FoodId);
    }

    [Fact]
    public async Task Admin_CannotGetUpdateOrDeleteTheFood_AndSystemSearchHidesIt()
    {
        var admin = await TestActors.Admin(factory).CreateAsync(TestContext.Current.CancellationToken);
        var client = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);
        var request = GranolaRequest();
        var created = await CreateAsync(client, request);

        (await GetFoodAsync(admin, created.FoodId)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var update = await admin.Http.PutAsJsonAsync($"/foods/{created.FoodId}", new UpdateFoodRequest
        {
            FoodId = created.FoodId,
            Name = "Renamed",
            NutrientValue = new NutrientValueDto { Kcal = 100, Protein = 10, Carbs = 10, Fat = 2 },
            CommonServings = [new ServingSizeDto { Label = "100 g", WeightGrams = 100 }],
        }, TestContext.Current.CancellationToken);
        update.StatusCode.Should().Be(HttpStatusCode.NotFound);

        var delete = await admin.Http.DeleteAsync($"/foods/{created.FoodId}", TestContext.Current.CancellationToken);
        delete.StatusCode.Should().Be(HttpStatusCode.NotFound);

        (await SearchIdsAsync(admin, request.Name)).Should().NotContain(created.FoodId);
    }
}
