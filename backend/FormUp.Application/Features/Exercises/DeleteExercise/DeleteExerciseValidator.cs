using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.Exercises.DeleteExercise;

/// <summary>
/// Validates the <see cref="DeleteExerciseRequest"/>.
/// </summary>
public class DeleteExerciseValidator : Validator<DeleteExerciseRequest>
{
    /// <summary>
    /// Initializes validation rules for deleting an exercise.
    /// </summary>
    public DeleteExerciseValidator()
    {
        RuleFor(x => x.PublicWorkoutResolution)
            .IsInEnum()
            .When(x => x.PublicWorkoutResolution.HasValue);
    }
}
