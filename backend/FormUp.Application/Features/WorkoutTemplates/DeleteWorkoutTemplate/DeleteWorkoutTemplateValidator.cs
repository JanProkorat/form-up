using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;

/// <summary>
/// Validates <see cref="DeleteWorkoutTemplateRequest"/>.
/// </summary>
public class DeleteWorkoutTemplateValidator : Validator<DeleteWorkoutTemplateRequest>
{
    /// <summary>
    /// Initializes validation rules for deleting a workout template.
    /// </summary>
    public DeleteWorkoutTemplateValidator()
    {
        RuleFor(x => x.TemplateId).NotEmpty();

        RuleFor(x => x.Version).GreaterThanOrEqualTo(1);

        RuleFor(x => x.PublicSessionResolution)
            .IsInEnum()
            .When(x => x.PublicSessionResolution.HasValue);
    }
}
