import type { TFunction } from 'i18next';
import {
  AutomationActionType,
  type DayOfWeek,
  AutomationEventType,
  AutomationOffsetDirection,
  AutomationScheduleUnit,
  AutomationTriggerKind,
  type AutomationRuleDto,
  type AutomationRuleSummaryDto,
} from '@/api/automations';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A calendar date (day and month, no weekday) in the coach's language, or an em dash when there is none.
 * A date-only value is read as a local day so no time zone moves it.
 */
export function formatNextSend(iso: string | undefined, language: string): string {
  if (!iso) {
    return '—';
  }
  const dateOnly = DATE_ONLY.exec(iso);
  const date = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(date);
}

/** "16 clients", with " · 1 custom" / " · 1 paused" only when above zero. */
export function appliesToLabel(summary: AutomationRuleSummaryDto | undefined, t: TFunction): string {
  if (!summary) {
    return '—';
  }
  const parts = [t('automations.table.clients', { count: summary.clientCount ?? 0 })];
  if ((summary.customCount ?? 0) > 0) {
    parts.push(t('automations.table.custom', { count: summary.customCount }));
  }
  if ((summary.pausedCount ?? 0) > 0) {
    parts.push(t('automations.table.paused', { count: summary.pausedCount }));
  }
  return parts.join(' · ');
}

/** Drawer footer line for a saved rule; null when there is no summary to show. */
export function summaryFooter(
  summary: AutomationRuleSummaryDto | undefined,
  t: TFunction,
  language: string,
): string | null {
  if (!summary) {
    return null;
  }
  const count = summary.clientCount ?? 0;
  if (summary.nextSendAt) {
    return t('automations.drawer.footer.next', { date: formatNextSend(summary.nextSendAt, language), count });
  }
  return t('automations.drawer.footer.appliesTo', { count });
}

/** The two events that pair with the payment actions. */
export const PAYMENT_EVENT_TYPES: readonly AutomationEventType[] = [
  AutomationEventType.PaymentDue,
  AutomationEventType.PaymentOverdue,
];

export const isPaymentEvent = (eventType: AutomationEventType | undefined): boolean =>
  eventType === AutomationEventType.PaymentDue || eventType === AutomationEventType.PaymentOverdue;

export const isPaymentAction = (actionType: AutomationActionType | undefined): boolean =>
  actionType === AutomationActionType.RequestPayment || actionType === AutomationActionType.NotifyCoachPayment;

/** A payment rule is timed by its due date, so it has no next send of its own. */
export const isPaymentRule = (rule: { actionType?: AutomationActionType }): boolean => isPaymentAction(rule.actionType);

/** A rule is a weekly check-in rule exactly when it carries a check-in weekday. */
export function isCheckInRule(rule: { scheduleWeekday?: DayOfWeek }): boolean {
  return rule.scheduleWeekday != null;
}

/** "every Thursday", one phrase per weekday so each language can inflect it. */
export function weekdayEvery(day: DayOfWeek, t: TFunction): string {
  return t(`automations.weekday.every.${day}`);
}

/** "18:00" from a stored time of day. */
export function shortTime(time: string | undefined): string {
  return (time ?? '09:00:00').slice(0, 5);
}

/** The row's "When" cell. Only a check-in rule names a weekday, the one the coach chose. */
export function whenLabel(rule: AutomationRuleDto, t: TFunction): string {
  const time = shortTime(rule.localTime);
  if (rule.scheduleWeekday != null) {
    const day = weekdayEvery(rule.scheduleWeekday, t);
    return t('automations.table.checkInWhen', { day: day.charAt(0).toLocaleUpperCase() + day.slice(1), time });
  }
  if (rule.triggerKind === AutomationTriggerKind.Schedule) {
    const key = rule.scheduleUnit === AutomationScheduleUnit.Days ? 'everyDays' : 'everyWeeks';
    return t(`automations.table.${key}`, { count: rule.scheduleInterval ?? 1, time });
  }
  const event = rule.eventType ? t(`automations.events.${rule.eventType}`) : '';
  const days = rule.eventOffsetDays ?? 0;
  if (days === 0) {
    return event;
  }
  if (rule.eventType === AutomationEventType.ClientInactive) {
    return t('automations.table.offsetInactive', { event, count: days });
  }
  const isBefore = rule.eventOffsetDirection === AutomationOffsetDirection.Before;
  const phrase = t(`automations.table.${isBefore ? 'eventsBefore' : 'eventsAfter'}.${rule.eventType}`);
  return t(`automations.table.${isBefore ? 'offsetBefore' : 'offsetAfter'}`, { event: phrase, count: days });
}

export type AutomationTileTone = 'form' | 'photos' | 'measurements' | 'checkIn' | 'payment';

/** The icon tile tone for a rule's action. */
export function toneForAction(action: AutomationActionType | undefined): AutomationTileTone {
  switch (action) {
    case AutomationActionType.RequestProgressPhotos:
      return 'photos';
    case AutomationActionType.RequestMeasurements:
      return 'measurements';
    case AutomationActionType.RequestPayment:
    case AutomationActionType.NotifyCoachPayment:
      return 'payment';
    default:
      return 'form';
  }
}

/** The row's Action cell: an overdue payment request is a reminder. */
export function actionLabel(rule: { actionType?: AutomationActionType; eventType?: AutomationEventType }, t: TFunction): string {
  const action = rule.actionType ?? AutomationActionType.SendForm;
  if (action === AutomationActionType.RequestPayment && rule.eventType === AutomationEventType.PaymentOverdue) {
    return t('automations.actions.RequestPaymentReminder');
  }
  return t(`automations.actions.${action}`);
}

/** "QR Platba · app and email"; a row that does not carry the channel flags says only "QR Platba". */
function paymentChannelsSubtitle(rule: AutomationRuleDto, t: TFunction): string {
  const email = rule.sendPaymentEmail;
  const app = rule.sendPaymentAppNotification;
  if (email === undefined && app === undefined) {
    return t('automations.table.subtitlePayment');
  }
  const channels = email && app ? 'Both' : app ? 'App' : 'Email';
  return t(`automations.table.subtitlePaymentChannels${channels}`);
}

/** The row's subtitle, derived from the action. */
export function subtitleFor(rule: AutomationRuleDto, formTitle: string | undefined, t: TFunction): string {
  switch (rule.actionType) {
    case AutomationActionType.SendForm:
      if (formTitle && isCheckInRule(rule) && rule.reminderAfterHours != null) {
        return t('automations.table.subtitleCheckInReminder', { name: formTitle, hours: rule.reminderAfterHours });
      }
      return formTitle ? t('automations.table.subtitleForm', { name: formTitle }) : t('automations.table.subtitleFormUnknown');
    case AutomationActionType.RequestProgressPhotos:
      return t('automations.table.subtitlePhotos');
    case AutomationActionType.RequestPayment:
      return paymentChannelsSubtitle(rule, t);
    case AutomationActionType.NotifyCoachPayment:
      return t(
        rule.eventType === AutomationEventType.PaymentOverdue
          ? 'automations.table.subtitleNotifyOverdue'
          : 'automations.table.subtitleNotifyDue',
      );
    default:
      return t('automations.table.subtitleMeasurements');
  }
}
