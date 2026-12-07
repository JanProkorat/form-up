using FluentAssertions;
using FluentValidation.TestHelper;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="DeleteWorkoutTemplateValidator"/>.
/// </summary>
public class DeleteWorkoutTemplateValidatorTests
{
    private readonly DeleteWorkoutTemplateValidator _validator = new();

    [Theory]
    [InlineData(null, true)]
    [InlineData(PublicSessionResolution.MakeSessionsPrivate, true)]
    [InlineData(PublicSessionResolution.RemoveFromSessions, true)]
    [InlineData((PublicSessionResolution)99, false)]
    public void PublicSessionResolution_MustBeAKnownValueWhenSent(PublicSessionResolution? resolution, bool valid)
    {
        var request = new DeleteWorkoutTemplateRequest
        {
            TemplateId = Guid.NewGuid(),
            Version = 1,
            PublicSessionResolution = resolution
        };

        _validator.TestValidate(request).IsValid.Should().Be(valid);
    }
}
