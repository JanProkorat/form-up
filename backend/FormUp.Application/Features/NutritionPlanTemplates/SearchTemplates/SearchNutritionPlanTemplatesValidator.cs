using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FluentValidation;

namespace FormUp.Application.Features.NutritionPlanTemplates.SearchTemplates;

/// <summary>
/// Validates <see cref="SearchNutritionPlanTemplatesRequest"/>. Paging and search-term length are
/// validated by <c>LibrarySearchHelper</c>; this covers the template-specific filters.
/// </summary>
public class SearchNutritionPlanTemplatesValidator : Validator<SearchNutritionPlanTemplatesRequest>
{
    private const int MaxNumericFilterValues = 20;

    /// <summary>
    /// Initializes validation rules for nutrition plan template search.
    /// </summary>
    public SearchNutritionPlanTemplatesValidator()
    {
        RuleFor(x => x.Goals)
            .Must(values => values.Count <= Enum.GetValues<PrimaryGoal>().Length)
            .WithMessage("Too many Goals values supplied.");

        RuleForEach(x => x.Goals).IsInEnum();

        RuleFor(x => x.Usages)
            .Must(values => values.Count <= Enum.GetValues<NutritionTemplateUsage>().Length)
            .WithMessage("Too many Usages values supplied.");

        RuleForEach(x => x.Usages).IsInEnum();

        RuleFor(x => x.WeekCounts)
            .Must(values => values.Count <= MaxNumericFilterValues)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("At most 20 WeekCounts values may be supplied.");

        RuleForEach(x => x.WeekCounts)
            .GreaterThan(0).WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.MealsPerDay)
            .Must(values => values.Count <= MaxNumericFilterValues)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("At most 20 MealsPerDay values may be supplied.");

        RuleForEach(x => x.MealsPerDay)
            .GreaterThan(0).WithErrorCode(ErrorCodes.OutOfRange);
    }
}
