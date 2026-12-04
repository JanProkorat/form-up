using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Features.Exercises.SearchExercises;
using FormUp.Application.Features.TrainingTags.CreateTrainingTag;
using FormUp.Application.Features.TrainingTags.ReplaceExerciseTrainingTags;
using FormUp.Application.Features.TrainingTags.UpdateTrainingTag;

namespace FormUp.Tests.Validators.TrainingTags;

/// <summary>
/// Rule-by-rule coverage for the training-tag request validators and the search <c>TagIds</c> rules.
/// </summary>
public class TrainingTagValidatorTests
{
    [Theory]
    [InlineData("", false)]
    [InlineData("   ", false)]
    [InlineData("Mobility", true)]
    public void CreateName_BlankIsRejected(string name, bool valid)
    {
        var result = new CreateTrainingTagValidator().TestValidate(new CreateTrainingTagRequest { Name = name });

        result.IsValid.Should().Be(valid);
    }

    [Fact]
    public void CreateName_BoundaryIsFiftyCharacters()
    {
        var validator = new CreateTrainingTagValidator();

        validator.TestValidate(new CreateTrainingTagRequest { Name = new string('a', 50) }).IsValid.Should().BeTrue();
        validator.TestValidate(new CreateTrainingTagRequest { Name = new string('a', 51) }).IsValid.Should().BeFalse();
    }

    [Fact]
    public void Update_EmptyTagIdOrBlankName_IsRejected()
    {
        var validator = new UpdateTrainingTagValidator();

        validator.TestValidate(new UpdateTrainingTagRequest { TagId = Guid.Empty, Name = "Ok" })
            .IsValid.Should().BeFalse();
        validator.TestValidate(new UpdateTrainingTagRequest { TagId = Guid.NewGuid(), Name = " " })
            .IsValid.Should().BeFalse();
        validator.TestValidate(new UpdateTrainingTagRequest { TagId = Guid.NewGuid(), Name = "Ok" })
            .IsValid.Should().BeTrue();
    }

    [Fact]
    public void Replace_TagListBoundaries()
    {
        var validator = new ReplaceExerciseTrainingTagsValidator();
        var exerciseId = Guid.NewGuid();

        List<Guid> Ids(int count) => Enumerable.Range(0, count).Select(_ => Guid.NewGuid()).ToList();

        validator.TestValidate(new ReplaceExerciseTrainingTagsRequest { ExerciseId = exerciseId, TagIds = Ids(20) })
            .IsValid.Should().BeTrue();
        validator.TestValidate(new ReplaceExerciseTrainingTagsRequest { ExerciseId = exerciseId, TagIds = Ids(21) })
            .IsValid.Should().BeFalse();
        validator.TestValidate(new ReplaceExerciseTrainingTagsRequest { ExerciseId = exerciseId, TagIds = [Guid.Empty] })
            .IsValid.Should().BeFalse();
        validator.TestValidate(new ReplaceExerciseTrainingTagsRequest { ExerciseId = Guid.Empty, TagIds = [] })
            .IsValid.Should().BeFalse();
    }

    [Fact]
    public void SearchTagIds_AtMostTwentyAndNoEmptyGuid()
    {
        var validator = new SearchExercisesValidator();

        validator.TestValidate(new SearchExercisesRequest { TagIds = Enumerable.Range(0, 20).Select(_ => Guid.NewGuid()).ToList() })
            .IsValid.Should().BeTrue();
        validator.TestValidate(new SearchExercisesRequest { TagIds = Enumerable.Range(0, 21).Select(_ => Guid.NewGuid()).ToList() })
            .IsValid.Should().BeFalse();
        validator.TestValidate(new SearchExercisesRequest { TagIds = [Guid.Empty] })
            .IsValid.Should().BeFalse();
    }
}
