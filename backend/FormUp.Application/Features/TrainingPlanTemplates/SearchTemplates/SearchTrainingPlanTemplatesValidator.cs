using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FluentValidation;

namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Validates <see cref="SearchTrainingPlanTemplatesRequest"/>. Paging and search-term length are
/// validated by <c>LibrarySearchHelper</c>; this covers the template-specific filters.
/// </summary>
public class SearchTrainingPlanTemplatesValidator : Validator<SearchTrainingPlanTemplatesRequest>
{
    private const int DaysInWeek = 7;

    /// <summary>
    /// Initializes validation rules for training plan template search.
    /// </summary>
    public SearchTrainingPlanTemplatesValidator()
    {
        RuleFor(x => x.Goals)
            .Must(values => values.Count <= Enum.GetValues<TrainingTemplateGoal>().Length)
            .WithMessage("Too many Goals values supplied.");

        RuleForEach(x => x.Goals).IsInEnum();

        RuleFor(x => x.Difficulties)
            .Must(values => values.Count <= Enum.GetValues<ExerciseDifficulty>().Length)
            .WithMessage("Too many Difficulties values supplied.");

        RuleForEach(x => x.Difficulties).IsInEnum();

        RuleFor(x => x.Lengths)
            .Must(values => values.Count <= Enum.GetValues<TrainingTemplateLengthRange>().Length)
            .WithMessage("Too many Lengths values supplied.");

        RuleForEach(x => x.Lengths).IsInEnum();

        RuleFor(x => x.DaysPerWeek)
            .Must(values => values.Count <= DaysInWeek)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("At most 7 DaysPerWeek values may be supplied.");

        RuleForEach(x => x.DaysPerWeek)
            .InclusiveBetween(1, DaysInWeek).WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.Usages)
            .Must(values => values.Count <= Enum.GetValues<TrainingTemplateUsage>().Length)
            .WithMessage("Too many Usages values supplied.");

        RuleForEach(x => x.Usages).IsInEnum();
    }
}
