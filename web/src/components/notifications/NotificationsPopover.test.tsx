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
      { path: '/workouts/:templateId', element: <div>{'Workout editor'}</div> },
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

describe('Notifications popover: exercise copied into workouts', () => {
  const FIRST_WORKOUT = 'b0000000-0000-4000-8000-000000000001';
  const SECOND_WORKOUT = 'b0000000-0000-4000-8000-000000000002';
  const copied = (actionPayload: string | null) =>
    notification({
      type: 'workoutexercisecopied',
      title: 'An exercise was made private',
      body: 'Your workouts keep a copy.',
      actionPayload,
    });

  it('opens the first of the comma-joined workouts', async () => {
    const { user, router } = await openPopover([
      copied(JSON.stringify({ exerciseName: 'Bench press', workoutIds: `${FIRST_WORKOUT},${SECOND_WORKOUT}`, copyId: 'c1' })),
    ]);

    expect(await screen.findByText('An exercise was made private')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open workout' }));

    expect(router.state.location.pathname).toBe(`/workouts/${FIRST_WORKOUT}`);
    expect(await screen.findByText('Workout editor')).toBeInTheDocument();
  });

  it.each([
    ['names no workout', JSON.stringify({ exerciseName: 'Bench press', workoutIds: '' })],
    ['is not JSON', 'not json'],
    ['is missing', null],
  ])('shows no link when the payload %s', async (_label, payload) => {
    await openPopover([copied(payload)]);

    expect(await screen.findByText('An exercise was made private')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open workout' })).not.toBeInTheDocument();
  });
});
