/**
 * Forms → Automations page: the payment rules (#1593). Pins the row wording, the Payments filter and the
 * translated message of a refused payment save.
 */
import { Outlet } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  AutomationActionType,
  AutomationEventType,
  AutomationOffsetDirection,
  AutomationScheduleUnit,
  AutomationTriggerKind,
} from '@/api/generated';
import type { AutomationRuleDto, UpdateAutomationRuleRequest } from '@/api/generated';
import { Toaster } from '@/components/ui/toast';
import AutomationsPage from '@/pages/AutomationsPage';
import { useToastStore } from '@/stores/toast';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const DUE_RULE_ID = '00000000-0000-0000-1593-000000000001';

const summary = { clientCount: 3, customCount: 0, pausedCount: 0 };

const paymentDue: AutomationRuleDto = {
  ruleId: DUE_RULE_ID,
  name: 'Rent request',
  actionType: AutomationActionType.RequestPayment,
  triggerKind: AutomationTriggerKind.Event,
  eventType: AutomationEventType.PaymentDue,
  eventOffsetDays: 7,
  eventOffsetDirection: AutomationOffsetDirection.Before,
  localTime: '09:00:00',
  sendPaymentEmail: true,
  sendPaymentAppNotification: true,
  enabled: true,
  summary,
};

const paymentOverdue: AutomationRuleDto = {
  ...paymentDue,
  ruleId: '00000000-0000-0000-1593-000000000002',
  name: 'Rent overdue',
  eventType: AutomationEventType.PaymentOverdue,
  eventOffsetDays: 3,
  eventOffsetDirection: AutomationOffsetDirection.After,
  sendPaymentAppNotification: false,
};

const notifyCoach: AutomationRuleDto = {
  ...paymentDue,
  ruleId: '00000000-0000-0000-1593-000000000003',
  name: 'Tell me about rent',
  actionType: AutomationActionType.NotifyCoachPayment,
  sendPaymentEmail: false,
  sendPaymentAppNotification: false,
};

const photos: AutomationRuleDto = {
  ruleId: '00000000-0000-0000-1593-000000000004',
  name: 'Monthly photos',
  actionType: AutomationActionType.RequestProgressPhotos,
  triggerKind: AutomationTriggerKind.Schedule,
  scheduleInterval: 4,
  scheduleUnit: AutomationScheduleUnit.Weeks,
  localTime: '09:00:00',
  enabled: true,
  summary: { ...summary, nextSendAt: '2026-06-18' },
};

function servePage(rules: AutomationRuleDto[]) {
  server.use(
    http.get(apiUrl('/trainer/automations/rules'), () => HttpResponse.json({ rules })),
    http.get(apiUrl('/trainer/questionnaires'), () => HttpResponse.json({ questionnaires: [] })),
    http.get(apiUrl('/trainer/client-tags'), () => HttpResponse.json({ tags: [] })),
    http.get(apiUrl('/trainer/clients'), () => HttpResponse.json({ clients: [], totalCount: 0 })),
    http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json({ features: {} })),
  );
}

function renderPage() {
  useToastStore.setState({ toasts: [] });
  return renderWithProviders(
    [
      {
        element: (
          <>
            <Outlet />
            <Toaster />
          </>
        ),
        children: [{ path: '*', element: <AutomationsPage /> }],
      },
    ],
    { auth: { roles: ['Trainer'] } },
  );
}

async function rowOf(name: string) {
  return (await screen.findByRole('button', { name })).closest('tr') as HTMLElement;
}

function rowSync(name: string) {
  return screen.getByRole('button', { name }).closest('tr') as HTMLElement;
}

describe('Automations page: payment rules', () => {
  it('words each payment row from its event, action and channels', async () => {
    servePage([paymentDue, paymentOverdue, notifyCoach, photos]);
    renderPage();

    const due = within(await rowOf('Rent request'));
    expect(due.getByText('7 days before a payment is due')).toBeInTheDocument();
    expect(due.getByText('Payment request')).toBeInTheDocument();
    expect(due.getByText('QR Platba · app and email')).toBeInTheDocument();

    const overdue = within(await rowOf('Rent overdue'));
    expect(overdue.getByText('3 days after the due date')).toBeInTheDocument();
    expect(overdue.getByText('Payment reminder')).toBeInTheDocument();
    expect(overdue.getByText('QR Platba · email')).toBeInTheDocument();

    const notify = within(await rowOf('Tell me about rent'));
    expect(notify.getByText('Notify me')).toBeInTheDocument();
    expect(notify.getByText('You get a notification to request the payment')).toBeInTheDocument();

    // A payment rule is timed by due dates: no next send, even where the rule counts clients.
    const nextSend = (name: string) => within(rowSync(name)).getAllByRole('cell')[4];
    expect(nextSend('Rent request')).toHaveTextContent('—');
    expect(nextSend('Monthly photos')).not.toHaveTextContent('—');
  });

  it('filters on both payment actions with the Payments chip', async () => {
    servePage([paymentDue, notifyCoach, photos]);
    const { user } = renderPage();

    await screen.findByRole('button', { name: 'Monthly photos' });
    await user.click(screen.getByRole('button', { name: 'Payments' }));

    expect(screen.getByRole('button', { name: 'Rent request' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tell me about rent' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Monthly photos' })).not.toBeInTheDocument();
  });

  it.each([
    [403, 'PAYMENTS_NOT_ENTITLED', "Payments aren't part of your plan."],
    [400, 'AUTOMATION_PAYMENT_CHANNEL_REQUIRED', 'Choose at least one way to send the payment request.'],
  ])('shows a translated message when the save is refused with %i %s', async (status, errorCode, message) => {
    servePage([paymentDue]);
    const bodies: UpdateAutomationRuleRequest[] = [];
    server.use(
      http.put(apiUrl(`/trainer/automations/rules/${DUE_RULE_ID}`), async ({ request }) => {
        bodies.push((await request.json()) as UpdateAutomationRuleRequest);
        return HttpResponse.json(
          { status, errorCode },
          { status, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }),
    );
    const { user } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Rent request' }));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('button', { name: 'Save rule' }));

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      actionType: AutomationActionType.RequestPayment,
      eventOffsetDirection: AutomationOffsetDirection.Before,
      sendPaymentEmail: true,
      sendPaymentAppNotification: true,
    });
    expect(await screen.findByText(message)).toBeInTheDocument();
    // The drawer stays open so the coach can fix the rule.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
