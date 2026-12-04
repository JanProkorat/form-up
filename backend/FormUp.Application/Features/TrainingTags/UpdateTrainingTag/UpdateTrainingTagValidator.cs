using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FluentValidation;

namespace FormUp.Application.Features.TrainingTags.UpdateTrainingTag;

/// <summary>
/// Validates the <see cref="UpdateTrainingTagRequest"/>.
/// </summary>
public class UpdateTrainingTagValidator : Validator<UpdateTrainingTagRequest>
{
    /// <summary>
    /// Initializes validation rules for renaming a training tag.
    /// </summary>
    public UpdateTrainingTagValidator()
    {
        RuleFor(x => x.TagId)
            .NotEmpty().WithErrorCode(ErrorCodes.Required);

        RuleFor(x => x.Name)
            .NotEmpty().WithErrorCode(ErrorCodes.Required)
            .MaximumLength(50).WithErrorCode(ErrorCodes.OutOfRange);
    }
}
