using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.TrainingPlanTemplates.CreateTemplate;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FormUp.Application.Features.TrainingPlanTemplates.UpdateTemplate;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Unit tests for the <c>TrainingDays</c> rules of the training plan template create and update
/// validators. Asserts on error codes, never on <c>PropertyName</c>.
/// </summary>
public class UpdateTrainingPlanTemplateValidatorTests
{
    private static UpdateTrainingPlanTemplateRequest ValidUpdate(List<int>? trainingDays) => new()
    {
        TemplateId = Guid.NewGuid(),
        Name = "Template",
        Version = 1,
        TrainingDays = trainingDays,
        Weeks = [new TrainingPlanTemplateWeekRequest { WeekNumber = 1, Days = [] }]
    };

    private static CreateTrainingPlanTemplateRequest ValidCreate(List<int>? trainingDays) => new()
    {
        Name = "Template",
        WeekCount = 2,
        TrainingDays = trainingDays
    };

    [Theory]
    [InlineData(null)]
    [InlineData(new int[0])]
    [InlineData(new[] { 1, 3, 5 })]
    [InlineData(new[] { 1, 7 })]
    public void Validate_ValidTrainingDays_Passes(int[]? trainingDays)
    {
        var days = trainingDays?.ToList();

        new UpdateTrainingPlanTemplateValidator().TestValidate(ValidUpdate(days)).IsValid.Should().BeTrue();
        new CreateTrainingPlanTemplateValidator().TestValidate(ValidCreate(days)).IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(new[] { 0 })]
    [InlineData(new[] { 8 })]
    [InlineData(new[] { 1, 9 })]
    public void Validate_TrainingDayOutOfRange_FailsWithOutOfRange(int[] trainingDays)
    {
        var updateResult = new UpdateTrainingPlanTemplateValidator().TestValidate(ValidUpdate([.. trainingDays]));
        var createResult = new CreateTrainingPlanTemplateValidator().TestValidate(ValidCreate([.. trainingDays]));

        updateResult.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
        createResult.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Fact]
    public void Validate_DuplicateTrainingDays_FailsWithOutOfRange()
    {
        var updateResult = new UpdateTrainingPlanTemplateValidator().TestValidate(ValidUpdate([1, 3, 3]));
        var createResult = new CreateTrainingPlanTemplateValidator().TestValidate(ValidCreate([2, 2]));

        updateResult.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
        createResult.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
    }

    [Theory]
    [InlineData(500, 500, true)]
    [InlineData(501, 0, false)]
    [InlineData(0, 501, false)]
    public void Validate_WeekAndDayNoteLength_CappedAt500(int weekNoteLength, int dayNoteLength, bool valid)
    {
        var request = ValidUpdate(null);
        request.Weeks[0].Note = new string('a', weekNoteLength);
        request.Weeks[0].Days = [new TrainingPlanTemplateDayRequest { DayOfWeek = 1, Note = new string('b', dayNoteLength) }];

        var result = new UpdateTrainingPlanTemplateValidator().TestValidate(request);

        if (valid)
        {
            result.IsValid.Should().BeTrue();
        }
        else
        {
            result.Errors.Should().ContainSingle().Which.ErrorCode.Should().Be(ErrorCodes.OutOfRange);
        }
    }
}
