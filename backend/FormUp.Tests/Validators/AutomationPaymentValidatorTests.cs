using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Automations.CreateAutomationRule;
using FormUp.Application.Features.Automations.OverrideClientAutomation;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Validator tests for the payment events and payment actions of an automation rule.
/// </summary>
public class AutomationPaymentValidatorTests
{
    private static CreateAutomationRuleRequest PaymentRule(
        AutomationEventType eventType = AutomationEventType.PaymentDue,
        AutomationActionType action = AutomationActionType.RequestPayment) => new()
    {
        Name = "Payment",
        ActionType = action,
        TriggerKind = AutomationTriggerKind.Event,
        EventType = eventType,
        EventOffsetDays = 3,
        EventOffsetDirection = eventType == AutomationEventType.PaymentDue
            ? AutomationOffsetDirection.Before
            : AutomationOffsetDirection.After,
    };

    private static TestValidationResult<CreateAutomationRuleRequest> Validate(CreateAutomationRuleRequest request) =>
        new CreateAutomationRuleValidator().TestValidate(request);

    private static void ShouldBeRejected(TestValidationResult<CreateAutomationRuleRequest> result) =>
        result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.AutomationEventInvalid);

    [Theory]
    [InlineData(AutomationEventType.PaymentDue, AutomationActionType.RequestPayment)]
    [InlineData(AutomationEventType.PaymentDue, AutomationActionType.NotifyCoachPayment)]
    [InlineData(AutomationEventType.PaymentOverdue, AutomationActionType.RequestPayment)]
    [InlineData(AutomationEventType.PaymentOverdue, AutomationActionType.NotifyCoachPayment)]
    public void Validate_PaymentEventWithPaymentAction_Passes(AutomationEventType eventType, AutomationActionType action)
    {
        Validate(PaymentRule(eventType, action)).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_RequestPaymentWithBothChannelsOff_FailsWithChannelCode()
    {
        var request = PaymentRule();
        request.SendPaymentEmail = false;
        request.SendPaymentAppNotification = false;

        Validate(request).Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.AutomationPaymentChannelRequired);
    }

    [Fact]
    public void Validate_NotifyCoachPaymentWithBothChannelsOff_IgnoresTheFlags()
    {
        var request = PaymentRule(action: AutomationActionType.NotifyCoachPayment);
        request.SendPaymentEmail = false;
        request.SendPaymentAppNotification = false;

        Validate(request).ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_PaymentEventWithNonPaymentAction_Fails()
    {
        var request = PaymentRule(action: AutomationActionType.RequestMeasurements);

        ShouldBeRejected(Validate(request));
    }

    [Fact]
    public void Validate_PaymentActionOnNonPaymentEventOrSchedule_Fails()
    {
        var onOtherEvent = PaymentRule();
        onOtherEvent.EventType = AutomationEventType.ClientJoined;
        onOtherEvent.EventOffsetDirection = AutomationOffsetDirection.After;

        var onSchedule = PaymentRule();
        onSchedule.TriggerKind = AutomationTriggerKind.Schedule;
        onSchedule.EventType = null;
        onSchedule.EventOffsetDays = null;
        onSchedule.EventOffsetDirection = null;
        onSchedule.ScheduleInterval = 1;
        onSchedule.ScheduleUnit = AutomationScheduleUnit.Days;
        onSchedule.LocalTime = TimeSpan.FromHours(9);

        ShouldBeRejected(Validate(onOtherEvent));
        ShouldBeRejected(Validate(onSchedule));
    }

    [Theory]
    [InlineData(AutomationEventType.PaymentDue, AutomationOffsetDirection.After)]
    [InlineData(AutomationEventType.PaymentOverdue, AutomationOffsetDirection.Before)]
    public void Validate_WrongDirection_Fails(AutomationEventType eventType, AutomationOffsetDirection direction)
    {
        var request = PaymentRule(eventType);
        request.EventOffsetDirection = direction;

        ShouldBeRejected(Validate(request));
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, true)]
    [InlineData(365, true)]
    [InlineData(366, false)]
    public void Validate_OffsetRange_IsZeroTo365(int offset, bool valid)
    {
        var request = PaymentRule();
        request.EventOffsetDays = offset;

        if (valid)
        {
            Validate(request).ShouldNotHaveAnyValidationErrors();
        }
        else
        {
            ShouldBeRejected(Validate(request));
        }
    }

    [Fact]
    public void Validate_PaymentRuleWithOncePerPlanOrQuestionnaire_Fails()
    {
        var oncePerPlan = PaymentRule();
        oncePerPlan.OncePerPlan = true;

        var withQuestionnaire = PaymentRule();
        withQuestionnaire.QuestionnaireId = Guid.NewGuid();

        Validate(oncePerPlan).Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.AutomationOncePerPlanNeedsPlanEvent);
        ShouldBeRejected(Validate(withQuestionnaire));
    }

    [Theory]
    [InlineData(AutomationEventType.PaymentDue, AutomationOffsetDirection.Before, true)]
    [InlineData(AutomationEventType.PaymentDue, AutomationOffsetDirection.After, false)]
    [InlineData(AutomationEventType.PaymentOverdue, AutomationOffsetDirection.After, true)]
    [InlineData(AutomationEventType.PaymentOverdue, AutomationOffsetDirection.Before, false)]
    public void Validate_OverrideTrigger_FollowsTheSamePaymentRules(
        AutomationEventType eventType, AutomationOffsetDirection direction, bool valid)
    {
        var result = new OverrideClientAutomationValidator().TestValidate(new OverrideClientAutomationRequest
        {
            ClientId = Guid.NewGuid(),
            RuleId = Guid.NewGuid(),
            TriggerKind = AutomationTriggerKind.Event,
            EventType = eventType,
            EventOffsetDays = 2,
            EventOffsetDirection = direction,
        });

        if (valid)
        {
            result.ShouldNotHaveAnyValidationErrors();
        }
        else
        {
            result.Errors.Should().Contain(e => e.ErrorCode == ErrorCodes.AutomationEventInvalid);
        }
    }
}
