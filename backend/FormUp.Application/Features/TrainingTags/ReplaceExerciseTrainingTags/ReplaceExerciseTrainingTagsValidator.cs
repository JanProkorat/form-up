using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FluentValidation;

namespace FormUp.Application.Features.TrainingTags.ReplaceExerciseTrainingTags;

/// <summary>
/// Validates the <see cref="ReplaceExerciseTrainingTagsRequest"/>. Tag ownership and exercise
/// visibility are endpoint-level checks.
/// </summary>
public class ReplaceExerciseTrainingTagsValidator : Validator<ReplaceExerciseTrainingTagsRequest>
{
    private const int MaxTagsPerExercise = 20;

    /// <summary>
    /// Initializes validation rules for replacing an exercise's training tags.
    /// </summary>
    public ReplaceExerciseTrainingTagsValidator()
    {
        RuleFor(x => x.ExerciseId)
            .NotEmpty().WithErrorCode(ErrorCodes.Required);

        // CascadeMode defaults to Continue, so every rule guards a null list itself.
        RuleFor(x => x.TagIds)
            .NotNull().WithErrorCode(ErrorCodes.Required)
            .Must(ids => ids is null || ids.Count <= MaxTagsPerExercise)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage($"An exercise may have at most {MaxTagsPerExercise} tags assigned.")
            .Must(ids => ids is null || ids.All(id => id != Guid.Empty))
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Tag ids must not be empty.");
    }
}
