using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Client.SubmitOnboarding;

namespace FormUp.Tests.Endpoints.Client;

/// <summary>
/// Unit tests for the dietary preference rules of <see cref="SubmitOnboardingValidator"/>.
/// </summary>
public class SubmitOnboardingValidatorTests
{
    private static SubmitOnboardingRequest ValidRequest() => new()
    {
        Age = 25, Sex = "Male", HeightCm = 180, WeightKg = 80, TargetWeightKg = 75,
        BodyType = "Mesomorph", PrimaryGoal = "GainMuscle", TimeHorizon = "SixMonths",
        JobType = "Sedentary", SleepHours = 7, StressLevel = 3,
        CurrentTrainingFrequency = "Regular", DesiredTrainingFrequency = "FourPerWeek",
        FitnessRating = 6, MealsPerDay = "FourToFive", PlanExperience = "TriedFailed",
        PrimaryMotivation = "Appearance",
    };

    private static bool Passes(List<DietaryPreference>? preferences)
    {
        var request = ValidRequest();
        request.DietaryPreferences = preferences;
        return new SubmitOnboardingValidator().TestValidate(request).IsValid;
    }

    [Fact]
    public void Validate_MissingDietaryPreferences_Passes() => Passes(null).Should().BeTrue();

    [Fact]
    public void Validate_EmptyDietaryPreferences_Passes() => Passes([]).Should().BeTrue();

    [Fact]
    public void Validate_AllEightDietaryPreferences_Passes() =>
        Passes([.. Enum.GetValues<DietaryPreference>()]).Should().BeTrue();

    [Fact]
    public void Validate_UndefinedDietaryPreference_Fails() =>
        Passes([(DietaryPreference)99]).Should().BeFalse();

    [Fact]
    public void Validate_DuplicateDietaryPreference_Fails() =>
        Passes([DietaryPreference.Keto, DietaryPreference.Keto]).Should().BeFalse();

    [Fact]
    public void Validate_NineDietaryPreferences_Fails() =>
        Passes([.. Enum.GetValues<DietaryPreference>(), DietaryPreference.Vegan]).Should().BeFalse();
}
