using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.ClientNutrition.CreateOwnFood;

/// <summary>
/// Validates the <see cref="CreateOwnFoodRequest"/>.
/// </summary>
public class CreateOwnFoodValidator : Validator<CreateOwnFoodRequest>
{
    /// <summary>Longest accepted trimmed name.</summary>
    public const int MaxNameLength = 200;

    /// <summary>Largest accepted amount, in grams.</summary>
    public const decimal MaxAmountGrams = 5000m;

    /// <summary>Largest accepted energy value, in kilocalories.</summary>
    public const decimal MaxKcal = 50000m;

    /// <summary>Largest accepted macro value, in grams.</summary>
    public const decimal MaxMacroGrams = 5000m;

    /// <summary>
    /// Initializes validation rules for creating a client's own food.
    /// </summary>
    public CreateOwnFoodValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty()
            .Must(name => name.Trim().Length <= MaxNameLength)
            .WithMessage($"Name must be at most {MaxNameLength} characters.");

        RuleFor(x => x.AmountGrams)
            .GreaterThan(0)
            .LessThanOrEqualTo(MaxAmountGrams);

        RuleFor(x => x.Kcal)
            .InclusiveBetween(0, MaxKcal)
            .When(x => x.Kcal.HasValue);

        RuleFor(x => x.Protein)
            .InclusiveBetween(0, MaxMacroGrams)
            .When(x => x.Protein.HasValue);

        RuleFor(x => x.Carbs)
            .InclusiveBetween(0, MaxMacroGrams)
            .When(x => x.Carbs.HasValue);

        RuleFor(x => x.Fat)
            .InclusiveBetween(0, MaxMacroGrams)
            .When(x => x.Fat.HasValue);

        RuleFor(x => x.Fiber)
            .InclusiveBetween(0, MaxMacroGrams)
            .When(x => x.Fiber.HasValue);
    }
}
