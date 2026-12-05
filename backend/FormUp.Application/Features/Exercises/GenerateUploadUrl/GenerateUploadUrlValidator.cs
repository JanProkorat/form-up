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
            .Must(ExerciseMedia.IsSupportedContentType)
            .WithErrorCode(ErrorCodes.InvalidExerciseUploadContentType)
            .WithMessage("Content type must be video/mp4, video/webm, video/quicktime, image/jpeg, image/png or image/webp.");
    }
}
