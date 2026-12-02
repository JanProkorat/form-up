/**
 * Notifications popover: the payment notification a coach gets from an automation (#1593).
 * Title and body come translated from the server; the web only adds the link to the client's Payment tab.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { NotificationDto } from '@/api/notifications';
import NotificationsPopover from '@/components/notifications/NotificationsPopover';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const CLIENT_ID = '00000000-0000-0000-1593-0000000000c1';

function notification(overrides: Partial<NotificationDto>): NotificationDto {
  return {
    id: '00000000-0000-0000-1593-0000000000a1',
    type: 'coachpaymentdue',
    title: 'Payment due soon',
    body: 'Client A owes 1,200 CZK by 1 Jul',
    timestamp: '2026-06-24T08:00:00Z',
    read: false,
    actionPayload: JSON.stringify({ clientName: 'Client A', clientId: CLIENT_ID, amount: 1200, dueDate: '2026-07-01' }),
    ...overrides,
  };
}

async function openPopover(items: NotificationDto[]) {
  server.use(
    http.get(apiUrl('/client/notifications'), () => HttpResponse.json({ items })),
    http.post(apiUrl(`/client/notifications/${items[0]?.id}/read`), () => new HttpResponse(null, { status: 204 })),
    http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json({ features: {} })),
  );
  const rendered = renderWithProviders(
    [
      { path: '/clients/:clientId/payment', element: <div>{'Payment tab'}</div> },
      {
        path: '*',
        element: <NotificationsPopover collapsed={false} rowClassName="" label="Notifications" />,
      },
    ],
    { auth: { roles: ['Trainer'] } },
  );
  await rendered.user.click(await screen.findByRole('button', { name: /^Notifications/ }));
  return rendered;
}

describe('Notifications popover: payment due', () => {
  it('links the notification to the client’s Payment tab', async () => {
    const { user, router } = await openPopover([notification({})]);

    expect(await screen.findByText('Payment due soon')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See payment' }));

    expect(router.state.location.pathname).toBe(`/clients/${CLIENT_ID}/payment`);
    expect(await screen.findByText('Payment tab')).toBeInTheDocument();
  });

  it('shows no link when the payload carries no client', async () => {
    await openPopover([notification({ actionPayload: JSON.stringify({ clientName: 'Client A' }) })]);

    expect(await screen.findByText('Payment due soon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See payment' })).not.toBeInTheDocument();
  });
});
