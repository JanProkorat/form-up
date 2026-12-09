using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Features.ClientNutrition.CreateOwnFood;

namespace FormUp.Tests.Endpoints.ClientNutrition;

/// <summary>
/// Unit tests for <see cref="CreateOwnFoodValidator"/>.
/// </summary>
public class CreateOwnFoodValidatorTests
{
    private static CreateOwnFoodRequest ValidRequest() => new()
    {
        Name = "Granola",
        AmountGrams = 50,
        Kcal = 220,
        Protein = 5,
        Carbs = 30,
        Fat = 8,
        Fiber = 3,
    };

    [Fact]
    public void Validate_ValidRequest_Passes()
    {
        new CreateOwnFoodValidator().TestValidate(ValidRequest()).IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_OnlyNameAndAmount_Passes()
    {
        var request = new CreateOwnFoodRequest { Name = "Water", AmountGrams = 250 };

        new CreateOwnFoodValidator().TestValidate(request).IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Validate_BlankName_Fails(string name)
    {
        var request = ValidRequest();
        request.Name = name;

        new CreateOwnFoodValidator().TestValidate(request).ShouldHaveValidationErrorFor(x => x.Name);
    }

    [Theory]
    [InlineData(200, true)]
    [InlineData(201, false)]
    public void Validate_NameLength_IsCheckedOnTheTrimmedName(int length, bool valid)
    {
        var request = ValidRequest();
        request.Name = $"  {new string('a', length)}  ";

        new CreateOwnFoodValidator().TestValidate(request).IsValid.Should().Be(valid);
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(-1, false)]
    [InlineData(0.1, true)]
    [InlineData(5000, true)]
    [InlineData(5000.1, false)]
    public void Validate_AmountGrams_Boundaries(double amount, bool valid)
    {
        var request = ValidRequest();
        request.AmountGrams = (decimal)amount;

        new CreateOwnFoodValidator().TestValidate(request).IsValid.Should().Be(valid);
    }

    [Fact]
    public void Validate_NegativeMacro_Fails()
    {
        var request = ValidRequest();
        request.Protein = -0.1m;

        new CreateOwnFoodValidator().TestValidate(request).ShouldHaveValidationErrorFor(x => x.Protein);
    }

    [Fact]
    public void Validate_KcalAboveCap_Fails()
    {
        var request = ValidRequest();
        request.Kcal = CreateOwnFoodValidator.MaxKcal + 1;

        new CreateOwnFoodValidator().TestValidate(request).ShouldHaveValidationErrorFor(x => x.Kcal);
    }
}
