using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Features.TrainingPlans.CopyTrainingPlan;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="CopyTrainingPlanValidator"/>.
/// </summary>
public class CopyTrainingPlanValidatorTests
{
    private static readonly DateTime NextMonday =
        DateTime.UtcNow.Date.AddDays(7 - (((int)DateTime.UtcNow.DayOfWeek + 6) % 7));

    private readonly CopyTrainingPlanValidator _validator = new();

    [Fact]
    public void Validate_FullValidRequest_Passes() =>
        _validator.TestValidate(new CopyTrainingPlanRequest { ClientId = Guid.NewGuid(), Name = "Copy", StartDate = NextMonday })
            .IsValid.Should().BeTrue();

    [Fact]
    public void Validate_InvalidFields_FailsWithCodes()
    {
        ErrorCodesFor(new CopyTrainingPlanRequest { Name = "" }).Should().Equal(ErrorCodes.Required, ErrorCodes.Required);
        ErrorCodesFor(new CopyTrainingPlanRequest { ClientId = Guid.NewGuid(), Name = new string('a', 201) })
            .Should().Equal(ErrorCodes.OutOfRange);
        ErrorCodesFor(new CopyTrainingPlanRequest { ClientId = Guid.NewGuid(), StartDate = NextMonday.AddDays(1) })
            .Should().Equal(ErrorCodes.StartDateNotMonday);
        ErrorCodesFor(new CopyTrainingPlanRequest { ClientId = Guid.NewGuid(), StartDate = NextMonday.AddDays(-28) })
            .Should().Equal(ErrorCodes.StartDateInPast);
    }

    private IEnumerable<string> ErrorCodesFor(CopyTrainingPlanRequest request) =>
        _validator.TestValidate(request).Errors.Select(error => error.ErrorCode);
}
