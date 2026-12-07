using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

/// <summary>
/// Validates <see cref="ListWorkoutTemplatesRequest"/>.
/// </summary>
public class ListWorkoutTemplatesValidator : Validator<ListWorkoutTemplatesRequest>
{
    private const int MaxTagFilters = 20;

    /// <summary>
    /// Initializes pagination and filter validation rules.
    /// </summary>
    public ListWorkoutTemplatesValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1).WithMessage("Page must be >= 1.");
        RuleFor(x => x.PageSize).InclusiveBetween(1, 200).WithMessage("PageSize must be between 1 and 200.");

        RuleFor(x => x.Query).MaximumLength(200);

        RuleFor(x => x.Owner).IsInEnum();
        RuleFor(x => x.Format).IsInEnum().When(x => x.Format.HasValue);
        RuleFor(x => x.BodyPart).IsInEnum().When(x => x.BodyPart.HasValue);
        RuleFor(x => x.Equipment).IsInEnum().When(x => x.Equipment.HasValue);

        RuleFor(x => x.TagIds)
            .Must(ids => ids is not null && ids.Count <= MaxTagFilters)
            .WithMessage($"At most {MaxTagFilters} tag filters are allowed.");
    }
}
