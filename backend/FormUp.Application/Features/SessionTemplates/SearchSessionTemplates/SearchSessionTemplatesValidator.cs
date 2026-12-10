using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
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
        RuleFor(x => x.Difficulties)
            .Must(values => values.Count <= Enum.GetValues<ExerciseDifficulty>().Length)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Too many Difficulties values supplied.");

        RuleForEach(x => x.Difficulties).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.BodyParts)
            .Must(values => values.Count <= Enum.GetValues<MuscleGroup>().Length)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Too many BodyParts values supplied.");

        RuleForEach(x => x.BodyParts).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.Formats)
            .Must(values => values.Count <= Enum.GetValues<WorkoutFormat>().Length)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Too many Formats values supplied.");

        RuleForEach(x => x.Formats).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange);

        RuleFor(x => x.Durations)
            .Must(values => values.Count <= Enum.GetValues<SessionDurationRange>().Length)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Too many Durations values supplied.");

        RuleForEach(x => x.Durations).IsInEnum().WithErrorCode(ErrorCodes.OutOfRange);
    }
}
