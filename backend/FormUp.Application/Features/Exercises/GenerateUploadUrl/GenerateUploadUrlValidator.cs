using FastEndpoints;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.Exercises.Shared;

namespace FormUp.Application.Features.Exercises.GenerateUploadUrl;

/// <summary>
/// Validates the <see cref="GenerateUploadUrlRequest"/>.
/// </summary>
public class GenerateUploadUrlValidator : Validator<GenerateUploadUrlRequest>
{
    /// <summary>
    /// Initializes validation rules for exercise media upload URLs.
    /// </summary>
    public GenerateUploadUrlValidator()
    {
        RuleFor(x => x.ContentType)
            .Must(ExerciseMedia.IsImageContentType)
            .WithErrorCode(ErrorCodes.InvalidExerciseUploadContentType)
            .WithMessage("Content type must be image/jpeg, image/png or image/webp.");
    }
}
