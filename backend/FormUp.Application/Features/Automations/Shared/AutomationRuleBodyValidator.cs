using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FluentValidation;

namespace FormUp.Application.Features.Automations.Shared;

/// <summary>
/// Shape rules for the identity and action of an automation rule, on top of the trigger rules.
/// </summary>
/// <typeparam name="T">The request type carrying a rule body.</typeparam>
public abstract class AutomationRuleBodyValidator<T> : AutomationTriggerBodyValidator<T>
    where T : AutomationRuleBody
{
    /// <summary>
    /// Initializes the shared name and action rules.
    /// </summary>
    protected AutomationRuleBodyValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);

        RuleFor(x => x.ActionType).IsInEnum();

        RuleFor(x => x.Message)
            .MaximumLength(AutomationTriggerBody.PhotoMessageMaxLength)
            .WithErrorCode(ErrorCodes.AutomationPhotoMessageTooLong)
            .WithMessage("A progress photos message can be at most 500 characters.")
            .When(x => x.ActionType == AutomationActionType.RequestProgressPhotos);

        RuleFor(x => x.QuestionnaireId)
            .NotNull()
            .WithErrorCode(ErrorCodes.AutomationQuestionnaireRequired)
            .WithMessage("A send-form rule needs a questionnaire.")
            .When(x => x.ActionType == AutomationActionType.SendForm);

        RuleFor(x => x)
            .Must(x => !AutomationCheckInGate.IsPaymentAction(x.ActionType)
                       || (x.TriggerKind == AutomationTriggerKind.Event
                           && AutomationPolledEventCalculator.IsPaymentEvent(x.EventType)))
            .WithErrorCode(ErrorCodes.AutomationEventInvalid)
            .WithMessage("A payment action needs a payment event trigger.");

        RuleFor(x => x)
            .Must(x => AutomationCheckInGate.IsPaymentAction(x.ActionType))
            .WithErrorCode(ErrorCodes.AutomationEventInvalid)
            .WithMessage("A payment event needs a payment action.")
            .When(x => x.TriggerKind == AutomationTriggerKind.Event
                       && AutomationPolledEventCalculator.IsPaymentEvent(x.EventType));

        RuleFor(x => x.QuestionnaireId)
            .Null()
            .WithErrorCode(ErrorCodes.AutomationEventInvalid)
            .WithMessage("A payment rule takes no questionnaire.")
            .When(x => AutomationCheckInGate.IsPaymentAction(x.ActionType));

        RuleFor(x => x)
            .Must(x => x.SendPaymentEmail || x.SendPaymentAppNotification)
            .WithErrorCode(ErrorCodes.AutomationPaymentChannelRequired)
            .WithMessage("A payment request rule needs at least one channel: email or app notification.")
            .When(x => x.ActionType == AutomationActionType.RequestPayment);
    }
}
