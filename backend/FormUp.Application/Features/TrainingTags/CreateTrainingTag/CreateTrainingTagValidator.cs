using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FluentValidation;

namespace FormUp.Application.Features.TrainingTags.CreateTrainingTag;

/// <summary>
/// Validates the <see cref="CreateTrainingTagRequest"/>. Name uniqueness per owner is an
/// endpoint-level check (validators cannot query MongoDB).
/// </summary>
public class CreateTrainingTagValidator : Validator<CreateTrainingTagRequest>
{
    /// <summary>
    /// Initializes validation rules for training tag creation.
    /// </summary>
    public CreateTrainingTagValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithErrorCode(ErrorCodes.Required)
            .MaximumLength(50).WithErrorCode(ErrorCodes.OutOfRange);
    }
}
