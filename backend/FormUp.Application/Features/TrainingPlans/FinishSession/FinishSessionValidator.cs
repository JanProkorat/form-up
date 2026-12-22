using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.TrainingPlans.FinishSession;

/// <summary>
/// Validator for <see cref="FinishSessionRequest"/>.
/// </summary>
public class FinishSessionValidator : Validator<FinishSessionRequest>
{
    public FinishSessionValidator()
    {
        RuleFor(x => x.PlanId)
            .NotEmpty();

        RuleFor(x => x.SessionId)
            .NotEmpty();
    }
}
