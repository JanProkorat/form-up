import { describe, expect, it } from 'vitest';
import {
  AutomationActionType,
  AutomationEventType,
  AutomationOffsetDirection,
  AutomationTriggerKind,
  DayOfWeek,
} from '@/api/automations';
import {
  automationRuleSchema,
  defaultRuleValues,
  eventChangePatch,
  formValuesToOverrideRequest,
  formValuesToRequest,
  overrideChanged,
  overrideInitialValues,
  type AutomationRuleFormValues,
} from '@/components/automations/automationRuleForm';

const PICKED_FORM_ID = '00000000-0000-0000-2308-0000000000f2';

const checkInRow = {
  ruleId: '00000000-0000-0000-2308-000000000001',
  actionType: AutomationActionType.SendForm,
  questionnaireId: '00000000-0000-0000-2308-0000000000f1',
  triggerKind: AutomationTriggerKind.Schedule,
  localTime: '18:00:00',
  scheduleWeekday: DayOfWeek.Thursday,
  answerWindowHours: 48,
};

describe('formValuesToOverrideRequest: the client’s check-in form', () => {
  it('seeds the pick from the row and leaves the rule’s own form alone', () => {
    const values = overrideInitialValues({ ...checkInRow, checkInQuestionnaireId: PICKED_FORM_ID });
    expect(values.checkInQuestionnaireId).toBe(PICKED_FORM_ID);
    expect(values.questionnaireId).toBe(checkInRow.questionnaireId);
  });

  it('sends the current pick on every check-in save, so a weekday-only change keeps it', () => {
    const initial = overrideInitialValues({ ...checkInRow, checkInQuestionnaireId: PICKED_FORM_ID });
    const weekdayOnly = { ...initial, scheduleWeekday: DayOfWeek.Monday };

    expect(formValuesToOverrideRequest(weekdayOnly).checkInQuestionnaireId).toBe(PICKED_FORM_ID);
    expect(overrideChanged(initial, weekdayOnly)).toBe(true);
  });

  it('sends no form when the client follows the rule, and counts a clear as a change', () => {
    const initial = overrideInitialValues({ ...checkInRow, checkInQuestionnaireId: PICKED_FORM_ID });
    const cleared = { ...initial, checkInQuestionnaireId: '' };

    expect(formValuesToOverrideRequest(cleared).checkInQuestionnaireId).toBeUndefined();
    expect(overrideChanged(initial, cleared)).toBe(true);
  });

  it('never sends a form for a rule that is not a check-in', () => {
    const photos = overrideInitialValues({
      ruleId: checkInRow.ruleId,
      actionType: AutomationActionType.RequestProgressPhotos,
      triggerKind: AutomationTriggerKind.Schedule,
    });
    // Even a stray value in the field must not reach the request: the server answers it with a 400.
    const stray = { ...photos, checkInQuestionnaireId: PICKED_FORM_ID };

    expect(formValuesToOverrideRequest(stray).checkInQuestionnaireId).toBeUndefined();
    expect(overrideChanged(photos, stray)).toBe(false);
  });
});

/** A valid payment-due rule as the form holds it after the coach picked the event. */
function paymentDueValues(overrides: Partial<AutomationRuleFormValues> = {}): AutomationRuleFormValues {
  const defaults = defaultRuleValues();
  return {
    ...defaults,
    name: 'Rent request',
    triggerKind: AutomationTriggerKind.Event,
    ...eventChangePatch(defaults.eventType, AutomationEventType.PaymentDue),
    eventType: AutomationEventType.PaymentDue,
    ...overrides,
  };
}

function errorPaths(values: AutomationRuleFormValues): string[] {
  const result = automationRuleSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
}

describe('payment rules: event, action and direction go together', () => {
  it('seeds a payment-due rule with 7 days before and both channels on', () => {
    const values = paymentDueValues();
    expect(values).toMatchObject({
      actionType: AutomationActionType.RequestPayment,
      eventOffsetDays: '7',
      eventOffsetDirection: AutomationOffsetDirection.Before,
      sendPaymentEmail: true,
      sendPaymentAppNotification: true,
    });
    expect(errorPaths(values)).toEqual([]);
  });

  it('forces After for an overdue payment and keeps the days the coach typed', () => {
    const patch = eventChangePatch(AutomationEventType.PaymentDue, AutomationEventType.PaymentOverdue);
    expect(patch.eventOffsetDirection).toBe(AutomationOffsetDirection.After);
    expect(patch.eventOffsetDays).toBeUndefined();
    expect(patch.actionType).toBe(AutomationActionType.RequestPayment);
  });

  it('resets the action and the form-only fields when an event crosses the payment boundary', () => {
    const toOrdinary = eventChangePatch(AutomationEventType.PaymentOverdue, AutomationEventType.PlanStarted);
    expect(toOrdinary).toMatchObject({
      actionType: AutomationActionType.SendForm,
      questionnaireId: '',
      message: '',
      skipWhilePreviousUnanswered: true,
    });

    const toPayment = eventChangePatch(AutomationEventType.FormAnswered, AutomationEventType.PaymentDue);
    expect(toPayment).toMatchObject({
      actionType: AutomationActionType.RequestPayment,
      oncePerPlan: false,
      skipWhilePreviousUnanswered: false,
      stopAfterEnabled: false,
    });

    // Moving between two ordinary events leaves the action alone.
    expect(eventChangePatch(AutomationEventType.PlanStarted, AutomationEventType.PlanEnded).actionType).toBeUndefined();
  });

  it('refuses a payment action on an ordinary event, and an ordinary action on a payment event', () => {
    expect(errorPaths(paymentDueValues({ eventType: AutomationEventType.ClientJoined }))).toContain('actionType');
    expect(errorPaths(paymentDueValues({ actionType: AutomationActionType.SendForm }))).toContain('actionType');
    expect(
      errorPaths(paymentDueValues({ triggerKind: AutomationTriggerKind.Schedule })),
    ).toContain('actionType');
  });

  it('refuses the wrong direction for the payment event', () => {
    expect(errorPaths(paymentDueValues({ eventOffsetDirection: AutomationOffsetDirection.After }))).toContain(
      'eventOffsetDirection',
    );
    expect(
      errorPaths(
        paymentDueValues({
          eventType: AutomationEventType.PaymentOverdue,
          eventOffsetDirection: AutomationOffsetDirection.Before,
        }),
      ),
    ).toContain('eventOffsetDirection');
  });

  it('needs at least one channel for a payment request, but not for a notification to the coach', () => {
    const noChannel = { sendPaymentEmail: false, sendPaymentAppNotification: false };
    expect(errorPaths(paymentDueValues(noChannel))).toContain('sendPaymentEmail');
    expect(
      errorPaths(paymentDueValues({ ...noChannel, actionType: AutomationActionType.NotifyCoachPayment })),
    ).toEqual([]);
    expect(errorPaths(paymentDueValues({ sendPaymentEmail: false }))).toEqual([]);
  });

  it('sends one channel, the fixed direction and none of the form-only fields', () => {
    const request = formValuesToRequest(
      paymentDueValues({ sendPaymentEmail: false, message: 'stale', stopAfterEnabled: true, oncePerPlan: true }),
    );
    expect(request).toMatchObject({
      actionType: AutomationActionType.RequestPayment,
      triggerKind: AutomationTriggerKind.Event,
      eventType: AutomationEventType.PaymentDue,
      eventOffsetDays: 7,
      eventOffsetDirection: AutomationOffsetDirection.Before,
      sendPaymentEmail: false,
      sendPaymentAppNotification: true,
      oncePerPlan: false,
      skipWhilePreviousUnanswered: false,
    });
    expect(request.message).toBeUndefined();
    expect(request.stopAfterSends).toBeUndefined();
    expect(request.questionnaireId).toBeUndefined();
  });

  it('sends no channel flags for a notification to the coach or an ordinary rule', () => {
    const notify = formValuesToRequest(paymentDueValues({ actionType: AutomationActionType.NotifyCoachPayment }));
    expect(notify.sendPaymentEmail).toBeUndefined();
    expect(notify.sendPaymentAppNotification).toBeUndefined();
    expect(formValuesToRequest(defaultRuleValues()).sendPaymentEmail).toBeUndefined();
  });
});
