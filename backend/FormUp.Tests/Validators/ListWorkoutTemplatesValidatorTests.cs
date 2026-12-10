using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;
using FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

namespace FormUp.Tests.Validators;

/// <summary>
/// Rule-by-rule tests for the workout-library list and delete request validators.
/// </summary>
public class ListWorkoutTemplatesValidatorTests
{
    private readonly ListWorkoutTemplatesValidator _list = new();
    private readonly DeleteWorkoutTemplateValidator _delete = new();

    [Fact]
    public void List_Defaults_Pass()
    {
        _list.TestValidate(new ListWorkoutTemplatesRequest()).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(0, 50)]
    [InlineData(1, 0)]
    [InlineData(1, 201)]
    public void List_PagingOutOfRange_Fails(int page, int pageSize)
    {
        var result = _list.TestValidate(new ListWorkoutTemplatesRequest { Page = page, PageSize = pageSize });

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void List_UndefinedEnums_Fail()
    {
        var result = _list.TestValidate(new ListWorkoutTemplatesRequest
        {
            Owner = (WorkoutOwnerTab)99,
            Formats = [(WorkoutFormat)99],
            BodyParts = [(MuscleGroup)999],
            Equipment = [(ExerciseEquipment)999]
        });

        result.Errors.Should().HaveCount(4);
    }

    [Fact]
    public void List_FilterListsOverCap_Fail()
    {
        var result = _list.TestValidate(new ListWorkoutTemplatesRequest
        {
            Formats = Enumerable.Repeat(WorkoutFormat.Standard, Enum.GetValues<WorkoutFormat>().Length + 1).ToList(),
            BodyParts = Enumerable.Repeat(MuscleGroup.Hips, Enum.GetValues<MuscleGroup>().Length + 1).ToList(),
            Equipment = Enumerable.Repeat(ExerciseEquipment.RowingMachine, Enum.GetValues<ExerciseEquipment>().Length + 1).ToList()
        });

        result.Errors.Should().HaveCount(3);
    }

    [Fact]
    public void List_MoreThanTwentyTagFilters_Fails()
    {
        var request = new ListWorkoutTemplatesRequest
        {
            TagIds = Enumerable.Range(0, 21).Select(_ => Guid.NewGuid()).ToList()
        };

        _list.TestValidate(request).ShouldHaveValidationErrorFor(x => x.TagIds);
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(-1, false)]
    [InlineData(1, true)]
    public void Delete_VersionMustBePositive(int version, bool valid)
    {
        var result = _delete.TestValidate(new DeleteWorkoutTemplateRequest
        {
            TemplateId = Guid.NewGuid(),
            Version = version
        });

        result.IsValid.Should().Be(valid);
    }
}
