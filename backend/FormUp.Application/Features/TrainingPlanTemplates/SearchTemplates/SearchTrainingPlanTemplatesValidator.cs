using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FluentValidation;

namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Validates <see cref="SearchTrainingPlanTemplatesRequest"/>. Paging and search-term length are
/// validated by <c>LibrarySearchHelper</c>; this covers the template-specific filters.
/// </summary>
public class SearchTrainingPlanTemplatesValidator : Validator<SearchTrainingPlanTemplatesRequest>
{
    /// <summary>
    /// Initializes validation rules for training plan template search.
    /// </summary>
    public SearchTrainingPlanTemplatesValidator()
    {
        RuleFor(x => x.DaysPerWeek)
            .InclusiveBetween(1, 7).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.DaysPerWeek.HasValue);

        RuleFor(x => x.MinWeeks)
            .GreaterThanOrEqualTo(1).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.MinWeeks.HasValue);

        RuleFor(x => x.MaxWeeks)
            .GreaterThanOrEqualTo(1).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.MaxWeeks.HasValue);

        RuleFor(x => x.MaxWeeks)
            .GreaterThanOrEqualTo(x => x.MinWeeks!.Value).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.MinWeeks.HasValue && x.MaxWeeks.HasValue);
    }
}
