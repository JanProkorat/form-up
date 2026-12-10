using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Exercises.SearchExercises;

/// <summary>
/// Validates the <see cref="SearchExercisesRequest"/>.
/// </summary>
public class SearchExercisesValidator : Validator<SearchExercisesRequest>
{
    /// <summary>
    /// Initializes validation rules for exercise search.
    /// </summary>
    public SearchExercisesValidator()
    {
        RuleFor(x => x.BodyParts)
            .Must(values => values.Count <= Enum.GetValues<MuscleGroup>().Length)
            .WithMessage("Too many BodyParts values supplied.");

        RuleForEach(x => x.BodyParts).IsInEnum();

        RuleFor(x => x.Equipment)
            .Must(values => values.Count <= Enum.GetValues<ExerciseEquipment>().Length)
            .WithMessage("Too many Equipment values supplied.");

        RuleForEach(x => x.Equipment).IsInEnum();

        RuleFor(x => x.Categories)
            .Must(values => values.Count <= Enum.GetValues<ExerciseCategory>().Length)
            .WithMessage("Too many Categories values supplied.");

        RuleForEach(x => x.Categories).IsInEnum();

        RuleFor(x => x.Difficulties)
            .Must(values => values.Count <= Enum.GetValues<ExerciseDifficulty>().Length)
            .WithMessage("Too many Difficulties values supplied.");

        RuleForEach(x => x.Difficulties).IsInEnum();

        RuleFor(x => x.Owners)
            .Must(values => values.Count <= Enum.GetValues<ExerciseVisibility>().Length)
            .WithMessage("Too many Owners values supplied.");

        RuleForEach(x => x.Owners).IsInEnum();

        RuleFor(x => x.TagIds)
            .Must(ids => ids.Count <= 20)
            .WithMessage("At most 20 tag ids may be supplied.");

        RuleForEach(x => x.TagIds)
            .NotEqual(Guid.Empty)
            .WithMessage("Tag ids must not be empty.");

        RuleFor(x => x.SortBy)
            .IsInEnum();

        RuleFor(x => x.SortDirection)
            .IsInEnum();

        RuleFor(x => x.Page)
            .GreaterThanOrEqualTo(1);

        RuleFor(x => x.PageSize)
            .InclusiveBetween(1, 100);
    }
}
