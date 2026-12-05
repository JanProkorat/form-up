using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.Exercises.GenerateUploadUrl;

namespace FormUp.Tests.Validators.Exercises;

/// <summary>
/// Rule coverage for <see cref="GenerateUploadUrlValidator"/>.
/// </summary>
public class GenerateUploadUrlValidatorTests
{
    private static readonly GenerateUploadUrlValidator Validator = new();

    [Theory]
    [InlineData("video/mp4")]
    [InlineData("video/webm")]
    [InlineData("video/quicktime")]
    [InlineData("image/jpeg")]
    [InlineData("image/png")]
    [InlineData("image/webp")]
    public void Validate_AcceptedContentType_Passes(string contentType)
    {
        Validator.TestValidate(new GenerateUploadUrlRequest { ExerciseId = Guid.NewGuid(), ContentType = contentType })
            .ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData("application/pdf")]
    [InlineData("image/gif")]
    [InlineData("video/x-msvideo")]
    [InlineData("")]
    public void Validate_UnsupportedContentType_FailsWithCode(string contentType)
    {
        var result = Validator.TestValidate(
            new GenerateUploadUrlRequest { ExerciseId = Guid.NewGuid(), ContentType = contentType });

        result.Errors.Should().ContainSingle()
            .Which.ErrorCode.Should().Be(ErrorCodes.InvalidExerciseUploadContentType);
    }
}
