using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Enums;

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
        RuleFor(x => x.Formats)
            .Must(values => values.Count <= Enum.GetValues<WorkoutFormat>().Length)
            .WithMessage("Too many Formats values supplied.");

        RuleForEach(x => x.Formats).IsInEnum();

        RuleFor(x => x.BodyParts)
            .Must(values => values.Count <= Enum.GetValues<MuscleGroup>().Length)
            .WithMessage("Too many BodyParts values supplied.");

        RuleForEach(x => x.BodyParts).IsInEnum();

        RuleFor(x => x.Equipment)
            .Must(values => values.Count <= Enum.GetValues<ExerciseEquipment>().Length)
            .WithMessage("Too many Equipment values supplied.");

        RuleForEach(x => x.Equipment).IsInEnum();

        RuleFor(x => x.TagIds)
            .Must(ids => ids is not null && ids.Count <= MaxTagFilters)
            .WithMessage($"At most {MaxTagFilters} tag filters are allowed.");
    }
}
