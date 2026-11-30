using FastEndpoints;
using FluentValidation;

namespace FormUp.Application.Features.Client.Collaborations.SetShareHistory;

/// <summary>
/// Validates the <see cref="SetCollaborationShareHistoryRequest"/>.
/// </summary>
public class SetCollaborationShareHistoryValidator : Validator<SetCollaborationShareHistoryRequest>
{
    /// <summary>
    /// Initializes validation rules for changing the history sharing choice.
    /// </summary>
    public SetCollaborationShareHistoryValidator()
    {
        RuleFor(x => x.ShareHistory)
            .NotNull()
            .WithMessage("ShareHistory is required.");
    }
}
