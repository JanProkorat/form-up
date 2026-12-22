using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;

namespace FormUp.Application.Features.TrainingPlans.CopyTrainingPlan;

/// <summary>
/// Validates the <see cref="CopyTrainingPlanRequest"/> with the start-date rules of plan creation.
/// </summary>
public class CopyTrainingPlanValidator : Validator<CopyTrainingPlanRequest>
{
    /// <summary>
    /// Initializes validation rules for copying a training plan.
    /// </summary>
    public CopyTrainingPlanValidator()
    {
        RuleFor(x => x.ClientId)
            .NotEmpty().WithErrorCode(ErrorCodes.Required);

        RuleFor(x => x.Name)
            .NotEmpty().WithErrorCode(ErrorCodes.Required)
            .MaximumLength(200).WithErrorCode(ErrorCodes.OutOfRange)
            .When(x => x.Name is not null);

        RuleFor(x => x.StartDate)
            .Must(d => d!.Value.DayOfWeek == DayOfWeek.Monday)
            .WithErrorCode(ErrorCodes.StartDateNotMonday)
            .WithMessage("Start date must be a Monday.")
            .When(x => x.StartDate.HasValue);

        RuleFor(x => x.StartDate)
            .Must(d => DateOnly.FromDateTime(d!.Value) >= DateOnly.FromDateTime(DateTime.UtcNow))
            .WithErrorCode(ErrorCodes.StartDateInPast)
            .WithMessage("Start date cannot be in the past.")
            .When(x => x.StartDate.HasValue);
    }
}
