using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FluentValidation;

namespace FormUp.Application.Features.TrainingPlanTemplates.CreateTemplate;

/// <summary>
/// Validates the <see cref="CreateTrainingPlanTemplateRequest"/>.
/// </summary>
public class CreateTrainingPlanTemplateValidator : Validator<CreateTrainingPlanTemplateRequest>
{
    /// <summary>
    /// Initializes validation rules for creating a training plan template.
    /// </summary>
    public CreateTrainingPlanTemplateValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithErrorCode(ErrorCodes.Required)
            .MaximumLength(200).WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.Description)
            .MaximumLength(2000).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.Description is not null);

        RuleFor(x => x)
            .Must(x => x.WeekCount.HasValue || x.Weeks is { Count: > 0 })
            .WithErrorCode(ErrorCodes.Required)
            .WithMessage("Provide either weekCount or weeks.");

        RuleFor(x => x)
            .Must(x => !(x.WeekCount.HasValue && x.Weeks is { Count: > 0 }))
            .WithErrorCode(ErrorCodes.MutuallyExclusiveFields)
            .WithMessage("weekCount and weeks are mutually exclusive.");

        RuleFor(x => x.WeekCount)
            .InclusiveBetween(1, 52).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.WeekCount.HasValue);

        RuleFor(x => x.Weeks)
            .Must(weeks => weeks!.Count <= 52).WithErrorCode(ErrorCodes.OutOfRange)
            .Must(weeks => weeks!.Select(w => w.WeekNumber).Distinct().Count() == weeks!.Count)
                .WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.Weeks is { Count: > 0 });

        RuleForEach(x => x.Weeks!)
            .ChildRules(TemplateWeekRuleSet.Configure)
            .When(x => x.Weeks is { Count: > 0 });

        RuleForEach(x => x.TrainingDays!)
            .InclusiveBetween(1, 7).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.TrainingDays is not null);

        RuleFor(x => x.TrainingDays)
            .Must(days => days!.Distinct().Count() == days!.Count).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.TrainingDays is not null);

        RuleFor(x => x.Goal)
            .IsInEnum().WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.Goal.HasValue);

        RuleFor(x => x.Difficulty)
            .IsInEnum().WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.Difficulty.HasValue);
    }
}
