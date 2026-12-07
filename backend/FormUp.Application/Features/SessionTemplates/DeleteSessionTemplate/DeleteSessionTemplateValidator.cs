using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;

namespace FormUp.Application.Features.SessionTemplates.DeleteSessionTemplate;

/// <summary>
/// Validates <see cref="DeleteSessionTemplateRequest"/>.
/// </summary>
internal sealed class DeleteSessionTemplateValidator : Validator<DeleteSessionTemplateRequest>
{
    /// <summary>
    /// Initializes validation rules for deleting a session template.
    /// </summary>
    public DeleteSessionTemplateValidator()
    {
        RuleFor(x => x.TemplateId).NotEmpty();

        RuleFor(x => x.Version).GreaterThanOrEqualTo(1).WithErrorCode(ErrorCodes.OutOfRange);
    }
}
