using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Services;

namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Validates <see cref="SearchSessionTemplatesRequest"/>.
/// </summary>
internal sealed class SearchSessionTemplatesValidator : Validator<SearchSessionTemplatesRequest>
{
    /// <summary>
    /// Initializes paging and filter validation rules.
    /// </summary>
    public SearchSessionTemplatesValidator()
    {
        RuleFor(x => x.Page).InclusiveBetween(1, LibrarySearchHelper.MaxPage).WithErrorCode(ErrorCodes.OutOfRange);
        RuleFor(x => x.PageSize).InclusiveBetween(1, LibrarySearchHelper.MaxPageSize).WithErrorCode(ErrorCodes.OutOfRange);
        RuleFor(x => x.Search).MaximumLength(LibrarySearchHelper.MaxSearchTermLength).WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.Owner).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange);
        RuleFor(x => x.Difficulty).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange).When(x => x.Difficulty.HasValue);
        RuleFor(x => x.BodyPart).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange).When(x => x.BodyPart.HasValue);
        RuleFor(x => x.Format).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange).When(x => x.Format.HasValue);

        RuleFor(x => x.MinMinutes).GreaterThanOrEqualTo(0).WithErrorCode(ErrorCodes.OutOfRange).When(x => x.MinMinutes.HasValue);
        RuleFor(x => x.MaxMinutes).GreaterThanOrEqualTo(0).WithErrorCode(ErrorCodes.OutOfRange).When(x => x.MaxMinutes.HasValue);

        RuleFor(x => x)
            .Must(x => x.MinMinutes!.Value <= x.MaxMinutes!.Value)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("MinMinutes")
            .WithMessage("MinMinutes must not be greater than MaxMinutes.")
            .When(x => x.MinMinutes.HasValue && x.MaxMinutes.HasValue);
    }
}
