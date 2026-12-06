using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FluentValidation;

namespace FormUp.Application.Features.TrainingTags.ReplaceWorkoutTrainingTags;

/// <summary>
/// Validates the <see cref="ReplaceWorkoutTrainingTagsRequest"/>. Tag ownership and workout
/// visibility are endpoint-level checks.
/// </summary>
public class ReplaceWorkoutTrainingTagsValidator : Validator<ReplaceWorkoutTrainingTagsRequest>
{
    private const int MaxTagsPerWorkout = 20;

    /// <summary>
    /// Initializes validation rules for replacing a workout's training tags.
    /// </summary>
    public ReplaceWorkoutTrainingTagsValidator()
    {
        RuleFor(x => x.WorkoutId)
            .NotEmpty().WithErrorCode(ErrorCodes.Required);

        // CascadeMode defaults to Continue, so every rule guards a null list itself.
        RuleFor(x => x.TagIds)
            .NotNull().WithErrorCode(ErrorCodes.Required)
            .Must(ids => ids is null || ids.Count <= MaxTagsPerWorkout)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage($"A workout may have at most {MaxTagsPerWorkout} tags assigned.")
            .Must(ids => ids is null || ids.All(id => id != Guid.Empty))
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithMessage("Tag ids must not be empty.");
    }
}
