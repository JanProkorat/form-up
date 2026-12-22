import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetTrainingPlanResponse } from '@/api/generated';
import {
  CLIENT_ID,
  CLIENT_USER_ID,
  addTrainingPlan,
  clientDashboard,
  newClientDetailState,
  renderTrainingTab,
  serveClientDetail,
} from '@/test/clientDetail';
import { ACTIVE_PLAN_ID, TRAINING_NOW, activePlan } from '@/test/clientTraining';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TRAINING_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const trainer = () => clientDashboard({ firstName: 'Eva', canViewTrainingPlans: true });

function serveActive(plan: () => GetTrainingPlanResponse | number = () => activePlan()) {
  const state = newClientDetailState({ dashboard: trainer() });
  const detailRequests = addTrainingPlan(
    state,
    { planId: ACTIVE_PLAN_ID, name: 'Strength base', status: 'Active', periodStart: '2026-11-02' },
    plan,
  );
  serveClientDetail(state);
  return { state, detailRequests };
}

const card = (name: string | RegExp) => screen.findByRole('region', { name });

describe('Training tab: access', () => {
  it('shows the tab between Overview and Nutrition for a training link', async () => {
    serveActive();
    renderTrainingTab();

    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent).slice(0, 3)).toEqual(['Overview', 'Training', 'Nutrition']);
  });

  it('hides the tab and redirects to Overview without the training capability', async () => {
    serveClientDetail(newClientDetailState());
    const { router } = renderTrainingTab();

    await waitFor(() => expect(router.state.location.pathname).toBe(`/clients/${CLIENT_ID}`));
    expect(screen.queryByRole('tab', { name: 'Training' })).not.toBeInTheDocument();
  });

  it('offers a retry when the plans do not load', async () => {
    const state = newClientDetailState({ dashboard: trainer() });
    serveClientDetail(state);
    let fail = true;
    server.use(
      http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/plans`), () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ plans: [] }),
      ),
      http.get(apiUrl('/training/plan-templates'), () => HttpResponse.json({ templates: [] })),
    );
    const { user } = renderTrainingTab();

    const retry = await screen.findByRole('button', { name: 'Retry' });
    fail = false;
    await user.click(retry);

    expect(await screen.findByRole('heading', { name: 'Eva has no training plan yet' })).toBeInTheDocument();
  });
});

describe('Training tab: current plan', () => {
  it('sums up the plan and warns about the next unpublished week', async () => {
    serveActive();
    const { user, router } = renderTrainingTab();

    const current = await card('Current training plan');
    expect(await within(current).findByText(/Week 3 of 8 · 4 days, ~\d+ min · made from a template · started Nov 2/))
      .toBeInTheDocument();
    expect(within(current).getByText('Week 4 needs publishing by Sunday')).toBeInTheDocument();
    expect(within(current).queryByText('Current training plan')).not.toBeInTheDocument();

    await user.click(within(current).getByRole('link', { name: 'Open editor' }));
    expect(router.state.location.pathname).toBe(`/clients/${CLIENT_ID}/training/${ACTIVE_PLAN_ID}`);
  });

  it('offers a retry when the plan detail does not load', async () => {
    let status: number | undefined = 500;
    serveActive(() => status ?? activePlan());
    const { user } = renderTrainingTab();

    const current = await card('Current training plan');
    const retry = await within(current).findByRole('button', { name: 'Retry' });
    status = undefined;
    await user.click(retry);

    expect(await within(current).findByText(/Week 3 of 8/)).toBeInTheDocument();
  });
});

describe('Training tab: this week', () => {
  it('counts the finished days, a session done ahead and each workout by format', async () => {
    serveActive();
    renderTrainingTab();

    const thisWeek = await card('This week');
    expect(await within(thisWeek).findByText('Week 3 · Mon – Wed done')).toBeInTheDocument();
    expect(within(thisWeek).getByText('of 3 sessions')).toBeInTheDocument();
    expect(within(thisWeek).getByText('done so far · 67 %')).toBeInTheDocument();

    const days = within(within(thisWeek).getByRole('list', { name: 'Sessions by day' })).getAllByRole('listitem');
    expect(days.map((day) => day.getAttribute('data-state'))).toEqual([
      'done', 'partly', 'rest', 'today', 'rest', 'done', 'rest',
    ]);
    expect(days[1]).toHaveTextContent('0/1');

    const formats = within(within(thisWeek).getByRole('list', { name: 'By format' })).getAllByRole('listitem');
    // The closed Monday session skipped an exercise, so its workout is not done.
    expect(formats.map((row) => row.textContent)).toEqual(['Sets & reps0/2', 'AMRAP1/1', 'Tabata1/1']);
  });

  it.each([
    [{ status: 'Draft' }, 'This plan isn’t active yet.'],
    [{ startDate: '2026-11-23' }, 'The plan starts on Nov 23.'],
    [{ startDate: '2026-08-31' }, 'This plan has ended.'],
    [{ startDate: '2026-10-26' }, 'Week 4 isn’t published yet.'],
  ])('says why there is nothing to count for %o', async (overrides, message) => {
    serveActive(() => activePlan(overrides as GetTrainingPlanResponse));
    renderTrainingTab();

    const thisWeek = await card('This week');
    expect(await within(thisWeek).findByText(message.replace('’', "'"))).toBeInTheDocument();
  });
});

describe('Training tab: is it working', () => {
  it('compares planned and logged top weights of the most trained exercise', async () => {
    serveActive();
    renderTrainingTab();

    const progress = await card('Is it working?');
    expect(await within(progress).findByText('+10 kg')).toBeInTheDocument();
    expect(within(progress).getByText('Back squat, 2 × 5')).toBeInTheDocument();
    expect(within(progress).getByText('Week 3: planned 70 kg, logged 70 kg')).toBeInTheDocument();
  });

  it('says so when no weight is logged', async () => {
    serveActive(() => activePlan({ sessionExecutions: [] }));
    renderTrainingTab();

    const progress = await card('Is it working?');
    expect(await within(progress).findByText('No weights logged yet.')).toBeInTheDocument();
  });
});

describe('Training tab: notes', () => {
  it('lists the newest notes as plain text, with the mood only when there is one', async () => {
    serveActive();
    renderTrainingTab();

    const notes = await card('Notes from Eva');
    const rows = await within(notes).findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Full body C');
    expect(rows[0]).toHaveTextContent('1/2 done');
    expect(rows[0]).not.toHaveTextContent('Mood');
    expect(rows[1]).toHaveTextContent('Upper push');
    expect(rows[1]).toHaveTextContent('“Squats & lunges felt light <b>today</b>.”');
    expect(within(rows[1]).getByRole('img', { name: 'Mood 4 of 5' })).toBeInTheDocument();
  });
});

describe('Training tab: live progress', () => {
  const event = (clientId: string) => ({
    clientId,
    sessionId: null,
    // The server sends both for every event; the id is null unless a single workout changed.
    workoutId: null,
    workoutComplete: false,
    date: '2026-11-19',
    completedExerciseCount: 1,
    totalExerciseCount: 1,
    sessionComplete: true,
    newCompliancePercent: 100,
    newStreak: 1,
    sessionsCompletedToday: 1,
    sessionsPlannedToday: 1,
  });

  it('refreshes the open plan on this client’s event and on reconnect, not on another client’s', async () => {
    const { detailRequests } = serveActive();
    const { realtime } = renderTrainingTab();
    await screen.findByText('+10 kg');
    const loaded = detailRequests.length;

    act(() => realtime.emit('trainingprogressupdated', event('someone-else')));
    act(() => realtime.emit('trainingprogressupdated', event(CLIENT_USER_ID.toUpperCase())));
    await waitFor(() => expect(detailRequests).toHaveLength(loaded + 1));

    act(() => realtime.reconnect());
    await waitFor(() => expect(detailRequests).toHaveLength(loaded + 2));
  });
});
