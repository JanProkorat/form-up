using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Exercises.CreateExercise;

namespace FormUp.Tests.Validators.Exercises;

/// <summary>
/// Rule coverage for <see cref="CreateExerciseValidator"/>.
/// </summary>
public class CreateExerciseValidatorTests
{
    private static CreateExerciseRequest Valid() => new()
    {
        Name = "Barbell Row",
        MainMuscles = [MuscleGroup.Back],
        AlsoWorkedMuscles = [MuscleGroup.Biceps],
        Equipment = [ExerciseEquipment.Barbell],
        InstructionSteps = ["Hinge at the hips.", "Pull the bar to the lower ribs."],
        Visibility = ExerciseVisibility.Mine,
    };

    private static readonly CreateExerciseValidator Validator = new();

    [Fact]
    public void Validate_ValidRequest_Passes()
    {
        Validator.TestValidate(Valid()).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(ExerciseVisibility.Mine)]
    [InlineData(ExerciseVisibility.Shared)]
    public void Validate_CoachVisibility_Passes(ExerciseVisibility visibility)
    {
        var request = Valid();
        request.Visibility = visibility;

        Validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_SystemVisibility_Fails()
    {
        var request = Valid();
        request.Visibility = ExerciseVisibility.System;

        Validator.TestValidate(request)
            .ShouldHaveValidationErrorFor(x => x.Visibility)
            .WithErrorMessage("Visibility must be Mine or Shared.");
    }

    [Fact]
    public void Validate_NoMainMuscle_Fails()
    {
        var request = Valid();
        request.MainMuscles = [];

        Validator.TestValidate(request)
            .ShouldHaveValidationErrorFor(x => x.MainMuscles)
            .WithErrorMessage("At least one main muscle is required.");
    }

    [Fact]
    public void Validate_MuscleInBothLists_Fails()
    {
        var request = Valid();
        request.AlsoWorkedMuscles = [MuscleGroup.Biceps, MuscleGroup.Back];

        Validator.TestValidate(request)
            .ShouldHaveValidationErrorFor(x => x.AlsoWorkedMuscles)
            .WithErrorMessage("A muscle cannot be both main and also worked.");
    }

    [Fact]
    public void Validate_DuplicateEquipment_Fails()
    {
        var request = Valid();
        request.Equipment = [ExerciseEquipment.Bench, ExerciseEquipment.Bench];

        Validator.TestValidate(request)
            .ShouldHaveValidationErrorFor(x => x.Equipment)
            .WithErrorMessage("Equipment must not contain duplicates.");
    }

    [Fact]
    public void Validate_EmptyEquipment_Passes()
    {
        var request = Valid();
        request.Equipment = [];

        Validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_TwentyOneSteps_Fails()
    {
        var request = Valid();
        request.InstructionSteps = Enumerable.Range(1, 21).Select(i => $"Step {i}").ToList();

        Validator.TestValidate(request)
            .ShouldHaveValidationErrorFor(x => x.InstructionSteps)
            .WithErrorMessage("At most 20 instruction steps are allowed.");
    }

    [Fact]
    public void Validate_TwentySteps_Passes()
    {
        var request = Valid();
        request.InstructionSteps = Enumerable.Range(1, 20).Select(i => $"Step {i}").ToList();

        Validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Validate_BlankStep_Fails(string step)
    {
        var request = Valid();
        request.InstructionSteps = [step];

        var result = Validator.TestValidate(request);

        result.Errors.Should().ContainSingle().Which.ErrorMessage.Should().Contain("must not be empty");
    }

    [Fact]
    public void Validate_StepOf501Characters_FailsAnd500Passes()
    {
        var tooLong = Valid();
        tooLong.InstructionSteps = [new string('a', 501)];
        var limit = Valid();
        limit.InstructionSteps = [new string('a', 500)];

        Validator.TestValidate(tooLong).Errors.Should().ContainSingle()
            .Which.ErrorMessage.Should().Contain("500 characters");
        Validator.TestValidate(limit).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_UndefinedEquipmentValue_Fails()
    {
        var request = Valid();
        request.Equipment = [(ExerciseEquipment)99];

        Validator.TestValidate(request).Errors.Should().ContainSingle()
            .Which.ErrorMessage.Should().Contain("range of values");
    }

    [Fact]
    public void Validate_EmptyName_Fails()
    {
        var request = Valid();
        request.Name = "";

        Validator.TestValidate(request).ShouldHaveValidationErrorFor(x => x.Name);
    }

    [Theory]
    [InlineData("https://www.youtube.com/watch?v=abc")]
    [InlineData("https://youtube.com/watch?v=abc")]
    [InlineData("https://m.youtube.com/watch?v=abc")]
    [InlineData("https://youtu.be/abc")]
    public void Validate_YouTubeVideoUrl_Passes(string videoUrl)
    {
        var request = Valid();
        request.VideoUrl = videoUrl;

        Validator.TestValidate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData("https://example.com/video.mp4")]
    [InlineData("http://www.youtube.com/watch?v=abc")]
    [InlineData("https://youtube.com.evil.test/watch?v=abc")]
    [InlineData("https://minio.test/form-up/exercises/videos/abc-def.mp4")]
    [InlineData("not a url")]
    public void Validate_NonYouTubeVideoUrl_FailsWithCode(string videoUrl)
    {
        var request = Valid();
        request.VideoUrl = videoUrl;

        Validator.TestValidate(request).Errors.Should().ContainSingle()
            .Which.ErrorCode.Should().Be(ErrorCodes.InvalidExerciseVideoUrl);
    }

    [Fact]
    public void Validate_ThumbnailUrl_FailsWithCode()
    {
        var request = Valid();
        request.ThumbnailUrl = "https://minio.test/form-up/exercises/thumbnails/abc-def.png";

        Validator.TestValidate(request).Errors.Should().ContainSingle()
            .Which.ErrorCode.Should().Be(ErrorCodes.InvalidExerciseThumbnailUrl);
    }
}
