/**
 * Automation rule drawer: the payment events (#1593). Pins the entitlement lock, the actions each event offers,
 * the two channel checkboxes and what a payment rule saves.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { AutomationActionType, AutomationEventType } from '@/api/generated';
import type { GetMySubscriptionResponse, SubscriptionFeaturesDto } from '@/api/generated';
import AutomationRuleDrawer from '@/components/automations/AutomationRuleDrawer';
import type { AutomationRuleFormValues } from '@/components/automations/automationRuleForm';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

function serveDrawerLoads(features: SubscriptionFeaturesDto) {
  server.use(
    http.get(apiUrl('/trainer/automations/rules'), () => HttpResponse.json({ rules: [] })),
    http.get(apiUrl('/trainer/questionnaires'), () => HttpResponse.json({ questionnaires: [] })),
    http.get(apiUrl('/trainer/client-tags'), () => HttpResponse.json({ tags: [] })),
    http.get(apiUrl('/trainer/clients'), () => HttpResponse.json({ clients: [], totalCount: 0 })),
    http.get(apiUrl('/users/me/subscription'), () => {
      const body: GetMySubscriptionResponse = { features };
      return HttpResponse.json(body);
    }),
  );
}

function renderDrawer() {
  const onSubmit = vi.fn<(values: AutomationRuleFormValues) => Promise<void>>().mockResolvedValue(undefined);
  const rendered = renderWithProviders(
    <AutomationRuleDrawer open onOpenChange={() => undefined} variant="global" onSubmit={onSubmit} isSaving={false} />,
    { auth: { roles: ['Trainer'] } },
  );
  return { ...rendered, onSubmit };
}

function eventSelect(drawer: HTMLElement) {
  return within(drawer).getByRole('combobox', { name: /^Event/ });
}

/** Switches the new rule to "After an event" and returns the drawer. */
async function openEventTrigger(user: ReturnType<typeof renderDrawer>['user']) {
  const drawer = await screen.findByRole('dialog');
  await user.click(within(drawer).getByRole('button', { name: 'After an event' }));
  return drawer;
}

describe('rule drawer: payment events', () => {
  it('shows the payment events disabled with a hint when the plan has no payments', async () => {
    serveDrawerLoads({ canUsePayments: false });
    const { user } = renderDrawer();

    const drawer = await openEventTrigger(user);
    const select = eventSelect(drawer);
    await waitFor(() => expect(within(select).getByRole('option', { name: 'A payment is due' })).toBeDisabled());
    expect(within(select).getByRole('option', { name: 'A payment is overdue' })).toBeDisabled();
    expect(within(select).getByRole('option', { name: 'A form is answered' })).toBeEnabled();
    expect(within(drawer).getByText(/need client payments in your plan/)).toBeInTheDocument();
  });

  it('offers the payment actions, 7 days before and both channels, and saves one channel', async () => {
    serveDrawerLoads({ canUsePayments: true });
    const { user, onSubmit } = renderDrawer();

    const drawer = await openEventTrigger(user);
    await user.type(within(drawer).getByLabelText('Name'), 'Rent request');
    await user.selectOptions(eventSelect(drawer), AutomationEventType.PaymentDue);

    expect(within(drawer).getByRole('button', { name: 'Payment request' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(drawer).getByRole('button', { name: 'Notify me' })).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: 'Send form' })).not.toBeInTheDocument();
    expect(within(drawer).queryByRole('textbox', { name: /^Message/ })).not.toBeInTheDocument();
    expect(within(drawer).queryByText('Skip a client while the previous one is unanswered')).not.toBeInTheDocument();
    expect(within(drawer).getByLabelText('Timing')).toHaveValue(7);
    // A payment event shows its timing as a readable phrase, not a one-option select.
    expect(within(drawer).getByText('Days before due date')).toBeInTheDocument();
    expect(within(drawer).queryByLabelText('Unit')).not.toBeInTheDocument();

    await user.click(within(drawer).getByRole('checkbox', { name: 'Email' }));
    await user.click(within(drawer).getByRole('button', { name: 'Save rule' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      actionType: AutomationActionType.RequestPayment,
      eventType: AutomationEventType.PaymentDue,
      sendPaymentEmail: false,
      sendPaymentAppNotification: true,
    });
  });

  it('blocks a payment request with no channel and tells the coach why', async () => {
    serveDrawerLoads({ canUsePayments: true });
    const { user, onSubmit } = renderDrawer();

    const drawer = await openEventTrigger(user);
    await user.type(within(drawer).getByLabelText('Name'), 'Rent request');
    await user.selectOptions(eventSelect(drawer), AutomationEventType.PaymentOverdue);
    await user.click(within(drawer).getByRole('checkbox', { name: 'Email' }));
    await user.click(within(drawer).getByRole('checkbox', { name: 'App notification' }));
    await user.click(within(drawer).getByRole('button', { name: 'Save rule' }));

    expect(await within(drawer).findByText('Choose at least one way to send the payment request.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('goes back to the ordinary actions when the event leaves the payment events', async () => {
    serveDrawerLoads({ canUsePayments: true });
    const { user } = renderDrawer();

    const drawer = await openEventTrigger(user);
    await user.selectOptions(eventSelect(drawer), AutomationEventType.PaymentDue);
    await user.selectOptions(eventSelect(drawer), AutomationEventType.PlanStarted);

    expect(within(drawer).getByRole('button', { name: 'Send form' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(drawer).queryByRole('button', { name: 'Payment request' })).not.toBeInTheDocument();
    expect(within(drawer).getByRole('textbox', { name: /^Message/ })).toBeInTheDocument();
  });
});
