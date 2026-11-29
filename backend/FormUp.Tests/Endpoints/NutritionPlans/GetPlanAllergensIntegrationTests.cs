using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.NutritionPlans;

/// <summary>
/// The plan detail carries the client's declared allergens plus the allergens of each food and recipe
/// in the plan. Real databases: the mock Mongo ignores the <c>$in</c> filters this proves.
/// </summary>
[Collection(TestCollection.Name)]
public class GetPlanAllergensIntegrationTests(FitnessApiFactory factory)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };

    private sealed record AllergenPlanDto(
        List<Allergen> ClientAllergens,
        Dictionary<Guid, List<Allergen>> FoodAllergens,
        Dictionary<Guid, List<Allergen>> RecipeAllergens);

    private sealed record Seeded(Guid PlanId, Guid MilkFoodId, Guid NutFoodId, Guid RecipeId, Guid OtherFoodId);

    private async Task<(Actor Coach, Actor Client)> LinkedPairAsync()
    {
        var coach = await TestActors.Nutritionist(factory).CreateAsync();
        var client = await TestActors.Client(factory).CreateAsync();
        await TestActors.Link(factory, coach, client).AsRole(UserRole.Nutritionist).CreateAsync();

        return (coach, client);
    }

    private async Task SetAllergiesAsync(Actor client, string allergies)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var onboarding = EntityBuilder.ClientOnboardingData
            .WithGeneratedId()
            .WithClientProfileId(client.ProfileId)
            .Build();
        onboarding.Allergies = allergies;
        db.ClientOnboardingData.Add(onboarding);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private static Food NewFood(Guid id, params string[] allergens) => new()
    {
        ExternalId = id,
        Name = $"Food {id:N}",
        Allergens = [.. allergens],
        Visibility = FoodVisibility.Public,
    };

    private async Task<Seeded> SeedPlanAsync(Guid clientUserId, Guid nutritionistId)
    {
        var seeded = new Seeded(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        var ct = TestContext.Current.CancellationToken;

        using var scope = factory.Services.CreateScope();
        var mongo = scope.ServiceProvider.GetRequiredService<IMongoContext>();

        await mongo.Foods.InsertManyAsync(
            [
                NewFood(seeded.MilkFoodId, "Milk"),
                NewFood(seeded.NutFoodId, "Peanuts"),
                NewFood(seeded.OtherFoodId, "Fish"),
            ],
            cancellationToken: ct);
        await mongo.Recipes.InsertOneAsync(
            new Recipe
            {
                ExternalId = seeded.RecipeId,
                Name = "Nut bowl",
                NutritionistId = nutritionistId,
                Foods = [new MealFood { FoodExternalId = seeded.NutFoodId, FoodName = "Nuts", AmountGrams = 50 }],
            },
            cancellationToken: ct);

        await mongo.NutritionPlans.InsertOneAsync(
            new NutritionPlan
            {
                ExternalId = seeded.PlanId,
                ClientId = clientUserId,
                NutritionistId = nutritionistId,
                Name = "Allergen plan",
                Status = NutritionPlanStatus.Draft,
                Version = 1,
                DateCreated = DateTime.UtcNow,
                Weeks =
                [
                    new PlanWeek
                    {
                        WeekNumber = 1,
                        Days =
                        [
                            new PlanDay
                            {
                                DayOfWeek = 1,
                                Meals =
                                [
                                    new PlanMeal
                                    {
                                        MealId = Guid.NewGuid(),
                                        Kind = MealKind.Lunch,
                                        Order = 1,
                                        Foods = [new MealFood { ItemId = Guid.NewGuid(), FoodExternalId = seeded.MilkFoodId, FoodName = "Milk" }],
                                        Recipes = [new MealRecipe { ItemId = Guid.NewGuid(), RecipeId = seeded.RecipeId, RecipeName = "Nut bowl" }],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
            cancellationToken: ct);

        return seeded;
    }

    [Fact]
    public async Task GetPlan_ClientAndPlanWithAllergens_ReturnsClientFoodAndRecipeAllergens()
    {
        var (coach, client) = await LinkedPairAsync();
        await SetAllergiesAsync(client, "Laktóza,nuts");
        var seeded = await SeedPlanAsync(client.UserId, coach.UserId);

        var response = await coach.Http.GetAsync($"/nutrition/plans/{seeded.PlanId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var plan = (await response.Content.ReadFromJsonAsync<AllergenPlanDto>(JsonOptions, TestContext.Current.CancellationToken))!;
        plan.ClientAllergens.Should().Equal(Allergen.Peanuts, Allergen.Milk, Allergen.TreeNuts);
        plan.FoodAllergens.Keys.Should().Equal(
            [seeded.MilkFoodId], "the library's other foods are not in this plan");
        plan.FoodAllergens[seeded.MilkFoodId].Should().Equal(Allergen.Milk);
        plan.RecipeAllergens.Keys.Should().Equal([seeded.RecipeId]);
        plan.RecipeAllergens[seeded.RecipeId].Should().Equal(Allergen.Peanuts);
    }

    [Fact]
    public async Task GetPlan_ClientWithoutOnboarding_ReturnsEmptyClientAllergens()
    {
        var (coach, client) = await LinkedPairAsync();
        var seeded = await SeedPlanAsync(client.UserId, coach.UserId);

        var response = await coach.Http.GetAsync($"/nutrition/plans/{seeded.PlanId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var plan = (await response.Content.ReadFromJsonAsync<AllergenPlanDto>(JsonOptions, TestContext.Current.CancellationToken))!;
        plan.ClientAllergens.Should().BeEmpty();
    }

    [Fact]
    public async Task GetPlan_AnotherCoachsPlan_Returns404()
    {
        var (coach, client) = await LinkedPairAsync();
        await SetAllergiesAsync(client, "nuts");
        var seeded = await SeedPlanAsync(client.UserId, Guid.NewGuid());

        var response = await coach.Http.GetAsync($"/nutrition/plans/{seeded.PlanId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
