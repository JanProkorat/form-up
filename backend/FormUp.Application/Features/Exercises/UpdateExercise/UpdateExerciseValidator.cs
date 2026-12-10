using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Exercises.Shared;

namespace FormUp.Application.Features.Exercises.UpdateExercise;

/// <summary>
/// Validates the <see cref="UpdateExerciseRequest"/>.
/// </summary>
public class UpdateExerciseValidator : Validator<UpdateExerciseRequest>
{
    /// <summary>
    /// Initializes validation rules for exercise update.
    /// </summary>
    public UpdateExerciseValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty()
            .MaximumLength(200);

        RuleFor(x => x.MainMuscles)
            .NotEmpty()
            .WithMessage("At least one main muscle is required.");

        RuleForEach(x => x.MainMuscles)
            .IsInEnum();

        RuleForEach(x => x.AlsoWorkedMuscles)
            .IsInEnum();

        RuleFor(x => x.AlsoWorkedMuscles)
            .Cascade(CascadeMode.Stop)
            .NotNull()
            .Must((req, also) => req.MainMuscles is null || !also.Intersect(req.MainMuscles).Any())
            .WithMessage("A muscle cannot be both main and also worked.");

        RuleForEach(x => x.Equipment)
            .IsInEnum();

        RuleFor(x => x.Equipment)
            .Cascade(CascadeMode.Stop)
            .NotNull()
            .Must(equipment => equipment.Distinct().Count() == equipment.Count)
            .WithMessage("Equipment must not contain duplicates.");

        RuleFor(x => x.InstructionSteps)
            .Cascade(CascadeMode.Stop)
            .NotNull()
            .Must(steps => steps.Count <= 20)
            .WithMessage("At most 20 instruction steps are allowed.");

        RuleForEach(x => x.InstructionSteps)
            .NotEmpty()
            .MaximumLength(500);

        RuleFor(x => x.Visibility)
            .IsInEnum()
            .NotEqual(ExerciseVisibility.System)
            .WithMessage("Visibility must be Mine or Shared.");

        RuleFor(x => x.PublicWorkoutResolution)
            .IsInEnum()
            .When(x => x.PublicWorkoutResolution is not null);

        RuleFor(x => x.Description)
            .MaximumLength(2000)
            .When(x => x.Description is not null);

        RuleFor(x => x.VideoUrl)
            .MaximumLength(ExerciseMedia.MaxUrlLength)
            .WithErrorCode(ErrorCodes.InvalidExerciseVideoUrl)
            .Must(ExerciseMedia.IsYouTubeUrl)
            .WithErrorCode(ErrorCodes.InvalidExerciseVideoUrl)
            .WithMessage("VideoUrl must be an https YouTube link.")
            .When(x => x.VideoUrl is not null);

        // Whether a thumbnail URL is this exercise's own blob needs the blob service, so the endpoint checks that.

        RuleFor(x => x.ThumbnailUrl)
            .MaximumLength(ExerciseMedia.MaxUrlLength)
            .WithErrorCode(ErrorCodes.InvalidExerciseThumbnailUrl)
            .When(x => x.ThumbnailUrl is not null);
    }
}
