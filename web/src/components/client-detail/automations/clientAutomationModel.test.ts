import { beforeAll, describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { AutomationRunStatus, AutomationSkipReason } from '@/api/automations';
import i18n from '@/i18n';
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
