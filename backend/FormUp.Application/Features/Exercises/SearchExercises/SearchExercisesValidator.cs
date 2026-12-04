using FastEndpoints;
using FluentValidation;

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
        RuleFor(x => x.BodyPart)
            .IsInEnum();

        RuleFor(x => x.Equipment)
            .IsInEnum();

        RuleFor(x => x.Category)
            .IsInEnum();

        RuleFor(x => x.Difficulty)
            .IsInEnum();

        RuleFor(x => x.Owner)
            .IsInEnum();

        RuleFor(x => x.Page)
            .GreaterThanOrEqualTo(1);

        RuleFor(x => x.PageSize)
            .InclusiveBetween(1, 100);
    }
}
