import { beforeAll, describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import {
  AutomationActionType,
  AutomationEventType,
  AutomationRunStatus,
  AutomationSkipReason,
} from '@/api/automations';
import i18n from '@/i18n';
import { subtitleFor } from '@/components/automations/automationFormat';
import { lastResultLabel } from '@/components/client-detail/automations/clientAutomationModel';

describe('lastResultLabel: payment skip reasons', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it.each([
    [AutomationSkipReason.BankAccountNotSet, 'Skipped Jun 18 · bank account not set'],
    [AutomationSkipReason.PaymentNotDue, 'Skipped Jun 18 · payment not due'],
  ])('words %s', (skipReason, expected) => {
    const label = lastResultLabel(
      { status: AutomationRunStatus.Skipped, skipReason, sentAt: '2026-06-18T09:00:00' },
      i18n.t as TFunction,
      'en',
    );
    expect(label).toBe(expected);
  });
});

describe('lastResultLabel: sent runs', () => {
  const sent = { status: AutomationRunStatus.Sent, sentAt: '2026-06-18T09:00:00' };

  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('says a payment run was only sent, never "not answered yet"', () => {
    for (const action of [AutomationActionType.RequestPayment, AutomationActionType.NotifyCoachPayment]) {
      expect(lastResultLabel(sent, i18n.t as TFunction, 'en', action)).toBe('Sent Jun 18');
    }
  });

  it('keeps "not answered yet" for a form run', () => {
    expect(lastResultLabel(sent, i18n.t as TFunction, 'en', AutomationActionType.SendForm)).toBe(
      'Sent Jun 18 · not answered yet',
    );
  });
});

describe('subtitleFor: notify-me payment rule', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it.each([AutomationEventType.PaymentDue, AutomationEventType.PaymentOverdue])('is short for %s', (eventType) => {
    expect(
      subtitleFor({ actionType: AutomationActionType.NotifyCoachPayment, eventType }, undefined, i18n.t as TFunction),
    ).toBe('Only a notification for you');
  });
});
