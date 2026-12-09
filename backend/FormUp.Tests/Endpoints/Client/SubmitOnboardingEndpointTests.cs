using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Client.SubmitOnboarding;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using NSubstitute;

namespace FormUp.Tests.Endpoints.Client;

/// <summary>
/// Unit tests for <see cref="SubmitOnboardingEndpoint"/>.
/// </summary>
public class SubmitOnboardingEndpointTests
{
    private readonly IAuditService _audit = Substitute.For<IAuditService>();
    private readonly IMacroCalculatorService _calculator = CreateCalculatorMock();
    private static readonly Guid UserId = Guid.NewGuid();

    private static IMacroCalculatorService CreateCalculatorMock()
    {
        var calc = Substitute.For<IMacroCalculatorService>();
        calc.CalculateBmr(Arg.Any<decimal>(), Arg.Any<decimal>(), Arg.Any<int>(), Arg.Any<BiologicalSex>())
            .Returns(1800m);
        calc.CalculateTdee(Arg.Any<decimal>(), Arg.Any<ActivityLevel>())
            .Returns(2500m);
        calc.ApplyGoalAdjustment(Arg.Any<decimal>(), Arg.Any<NutritionGoal>())
            .Returns(2750m);
        calc.CalculateMacroSplit(Arg.Any<decimal>(), Arg.Any<decimal>(), Arg.Any<decimal>(), Arg.Any<decimal>())
            .Returns(new GlobalNutritionSettings { ProteinGrams = 206, CarbsGrams = 309, FatGrams = 76 });
        return calc;
    }

    private static SubmitOnboardingRequest ValidRequest() => new()
    {
        Age = 25, Sex = "Male", HeightCm = 180, WeightKg = 80, TargetWeightKg = 75,
        BodyType = "Mesomorph", PrimaryGoal = "GainMuscle", TimeHorizon = "SixMonths",
        JobType = "Sedentary", SleepHours = 7, StressLevel = 3,
        CurrentTrainingFrequency = "Regular", DesiredTrainingFrequency = "FourPerWeek",
        FitnessRating = 6, GymAccess = "Yes",
        PreferredActivities = ["strength", "cardio"], Injuries = ["none"],
        MealsPerDay = "FourToFive", DietaryPreferences = [], Allergies = ["none"],
        DietRating = 3, PlanExperience = "TriedFailed",
        PastBlockers = ["time", "motivation"], PrimaryMotivation = "Appearance",
    };

    private SubmitOnboardingEndpoint CreateEndpoint(IApplicationDbContext db, IAuditService audit, Guid userId)
    {
        return Factory.Create<SubmitOnboardingEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(
                    EndpointTestHelpers.FakeUserClaims(userId, AppRoles.Client))),
            db, audit, _calculator);
    }

    /// <summary>
    /// Verifies that a valid onboarding submission saves data and syncs the client profile.
    /// </summary>
    [Fact]
    public async Task HappyPath_SavesOnboardingData_And_SyncsProfile()
    {
        var clientProfile = EntityBuilder.ClientProfile.WithUserId(UserId).Build();
        var db = new MockDbBuilder().With(clientProfile).Build();
        var ep = CreateEndpoint(db, _audit, UserId);

        await ep.HandleAsync(ValidRequest(), CancellationToken.None);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        clientProfile.IsOnboardingComplete.Should().BeTrue();
        clientProfile.HeightCm.Should().Be(180);
        clientProfile.WeightKg.Should().Be(80);
        clientProfile.DateOfBirth.Should().NotBeNull();
        await db.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    /// <summary>
    /// Verifies that picked dietary preferences are stored as sent, with no fallback to a default.
    /// </summary>
    [Fact]
    public async Task HappyPath_StoresDietaryPreferences_AndEmptyStaysEmpty()
    {
        var clientProfile = EntityBuilder.ClientProfile.WithUserId(UserId).Build();
        clientProfile.OnboardingData = EntityBuilder.ClientOnboardingData
            .WithClientProfileId(clientProfile.Id).Build();
        var db = new MockDbBuilder()
            .With(clientProfile)
            .With(clientProfile.OnboardingData)
            .Build();
        var request = ValidRequest();
        request.DietaryPreferences = [DietaryPreference.Vegan, DietaryPreference.GlutenFree];

        await CreateEndpoint(db, _audit, UserId).HandleAsync(request, CancellationToken.None);

        clientProfile.OnboardingData!.DietaryPreferences
            .Should().BeEquivalentTo([DietaryPreference.Vegan, DietaryPreference.GlutenFree]);

        request.DietaryPreferences = null;
        await CreateEndpoint(db, _audit, UserId).HandleAsync(request, CancellationToken.None);

        clientProfile.OnboardingData!.DietaryPreferences.Should().BeEmpty();
    }

    /// <summary>
    /// Verifies that re-submitting onboarding replaces existing data (idempotent).
    /// </summary>
    [Fact]
    public async Task Idempotent_ReplacesExistingOnboardingData()
    {
        var clientProfile = EntityBuilder.ClientProfile.WithUserId(UserId).Build();
        clientProfile.IsOnboardingComplete = true;
        clientProfile.OnboardingData = EntityBuilder.ClientOnboardingData
            .WithClientProfileId(clientProfile.Id).Build();

        var db = new MockDbBuilder()
            .With(clientProfile)
            .With(clientProfile.OnboardingData)
            .Build();

        var ep = CreateEndpoint(db, _audit, UserId);
        await ep.HandleAsync(ValidRequest(), CancellationToken.None);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
    }

    /// <summary>
    /// Verifies that the new Maintain and Performance goals map to a maintenance calorie adjustment.
    /// </summary>
    [Theory]
    [InlineData("Maintain")]
    [InlineData("Performance")]
    public async Task NewGoalValues_MapToMaintainNutritionGoal(string primaryGoal)
    {
        var clientProfile = EntityBuilder.ClientProfile.WithUserId(UserId).Build();
        var db = new MockDbBuilder().With(clientProfile).Build();
        var ep = CreateEndpoint(db, _audit, UserId);
        var request = ValidRequest();
        request.PrimaryGoal = primaryGoal;

        await ep.HandleAsync(request, CancellationToken.None);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        _calculator.Received(1).ApplyGoalAdjustment(Arg.Any<decimal>(), NutritionGoal.Maintain);
    }

    /// <summary>
    /// Verifies that a 404 is returned when no client profile exists for the user.
    /// </summary>
    [Fact]
    public async Task NoClientProfile_Returns404()
    {
        var db = new MockDbBuilder().Build();
        var ep = CreateEndpoint(db, _audit, UserId);

        await ep.HandleAsync(ValidRequest(), CancellationToken.None);

        ep.HttpContext.Response.StatusCode.Should().Be(404);
    }
}
