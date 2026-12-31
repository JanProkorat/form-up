/** The Training tab's past plans and its empty state: what each action sends and where it leads. */
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetTrainingPlanResponse, TrainingPlanTemplateSummaryDto } from '@/api/generated';
import { SessionResultStatus, TrainingTemplateGoal, WeekStatus } from '@/api/generated';
import {
  CLIENT_ID,
  addTrainingPlan,
  clientDashboard,
  newClientDetailState,
  renderTrainingTab,
  serveClientDetail,
  trainingPlan,
  type ClientDetailState,
  type CoachFeatures,
} from '@/test/clientDetail';
import { TRAINING_NOW } from '@/test/clientTraining';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

const PAST_ID = '00000000-0000-0000-2716-0000000000b1';
const NEW_PLAN_ID = '00000000-0000-0000-2716-0000000000b2';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TRAINING_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const TEMPLATES: TrainingPlanTemplateSummaryDto[] = [
  { templateId: 'fit', name: 'Beginner', goal: TrainingTemplateGoal.Fitness, weekCount: 6, daysPerWeek: 3, avgSessionMinutes: 40 },
  {
    templateId: 'str',
    name: 'Strength base',
    goal: TrainingTemplateGoal.GainMuscle,
    weekCount: 8,
    daysPerWeek: 5,
    avgSessionMinutes: 35,
  },
];

/** A two-week finished plan with four sessions, three of them done. */
function finishedPlan(): GetTrainingPlanResponse {
  const week = (weekNumber: number) => ({
    weekNumber,
    status: WeekStatus.Published,
    days: [1, 3].map((dayOfWeek) => ({ dayOfWeek, sessions: [{ sessionId: `${weekNumber}-${dayOfWeek}`, name: 'S' }] })),
  });
  return trainingPlan(PAST_ID, {
    name: 'Onboarding block',
    status: 'Completed',
    startDate: '2026-09-07',
    dateCompleted: '2026-09-20T12:00:00Z',
    weeks: [week(1), week(2)],
    sessionExecutions: ['1-1', '1-3', '2-1'].map((sessionId) => ({ sessionId, status: SessionResultStatus.Done })),
  });
}

function emptyState(overrides: ReturnType<typeof clientDashboard> = {}): ClientDetailState {
  return newClientDetailState({
    dashboard: clientDashboard({
      firstName: 'Eva',
      canViewTrainingPlans: true,
      onboarding: {
        primaryGoal: 'GainMuscle',
        desiredTrainingFrequency: 'FivePerWeek',
        currentTrainingFrequency: 'Regular',
        planExperience: 'TriedSucceeded',
        injuries: 'knees',
      },
      ...overrides,
    }),
  });
}

function addPastPlan(state: ClientDetailState) {
  addTrainingPlan(
    state,
    { planId: PAST_ID, name: 'Onboarding block', status: 'Completed', periodStart: '2026-09-07', periodEnd: '2026-09-20' },
    finishedPlan,
  );
}

function serve(state: ClientDetailState, features: CoachFeatures = {}) {
  serveClientDetail(state, features);
  server.use(http.get(apiUrl('/training/plan-templates'), () => HttpResponse.json({ templates: TEMPLATES, totalCount: 2 })));
}

function capture(path: string, answer: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    http.post(apiUrl(path), async ({ request }) => {
      bodies.push(await request.json());
      return answer();
    }),
  );
  return bodies;
}

const created = () => HttpResponse.json({ planId: NEW_PLAN_ID }, { status: 201 });
const editorPath = `/clients/${CLIENT_ID}/training/${NEW_PLAN_ID}`;

async function openRowMenu(user: ReturnType<typeof renderTrainingTab>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Actions for Onboarding block' }));
}

describe('Training tab: past plans', () => {
  function servePast() {
    const state = emptyState();
    addPastPlan(state);
    serve(state);
  }

  it('shows the dates, length and share of sessions done', async () => {
    servePast();
    renderTrainingTab();

    const past = await screen.findByRole('region', { name: 'Past plans' });
    expect(await within(past).findByText('75 %')).toBeInTheDocument();
    expect(within(past).getByText('Sep 7 – Sep 20 · 2 weeks')).toBeInTheDocument();
  });

  it('duplicates a plan for the same client and opens the copy', async () => {
    servePast();
    const bodies = capture(`/training/plans/${PAST_ID}/copy`, created);
    const { user, router } = renderTrainingTab();

    await openRowMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate for Eva' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });

  it.each([
    [() => problem(409, 'PLAN_OVERLAP'), 'The plan’s weeks overlap another plan this client already has.'],
    [() => new HttpResponse(null, { status: 404 }), 'Couldn’t copy the plan. Please try again.'],
  ])('says why a duplicate failed', async (answer, message) => {
    servePast();
    capture(`/training/plans/${PAST_ID}/copy`, answer);
    const { user } = renderTrainingTab();

    await openRowMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate for Eva' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('saves a plan as a template', async () => {
    servePast();
    const bodies = capture('/training/plan-templates/from-plan', created);
    const { user } = renderTrainingTab();

    await openRowMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Save as template' }));
    await user.click(await screen.findByRole('button', { name: 'Save template' }));

    await waitFor(() => expect(bodies).toEqual([{ planId: PAST_ID, name: 'Onboarding block', visibility: 'Private' }]));
  });
});

describe('Training tab: a plan finished before its start', () => {
  it('says so instead of a backwards range, and that no sessions were done', async () => {
    const state = emptyState();
    addTrainingPlan(
      state,
      { planId: PAST_ID, name: 'Onboarding block', status: 'Completed', periodStart: '2026-09-07', periodEnd: '2026-09-02' },
      () => ({ ...finishedPlan(), dateCompleted: '2026-09-02T12:00:00Z', sessionExecutions: [] }),
    );
    serve(state);
    renderTrainingTab();

    const past = await screen.findByRole('region', { name: 'Past plans' });
    expect(await within(past).findByText('no sessions done')).toBeInTheDocument();
    expect(within(past).getByText('Finished on Sep 2, before it started')).toBeInTheDocument();
    expect(within(past).queryByText('—')).not.toBeInTheDocument();
  });
});

describe('Training tab: a plan finished after its last week', () => {
  it('ends on the planned day in the list and on the timeline', async () => {
    const state = emptyState();
    const late = '2026-10-20T12:00:00Z';
    addTrainingPlan(
      state,
      { planId: PAST_ID, name: 'Onboarding block', status: 'Completed', periodStart: '2026-09-07', periodEnd: '2026-09-20T00:00:00Z' },
      () => ({ ...finishedPlan(), dateCompleted: late }),
    );
    addTrainingPlan(state, { planId: NEW_PLAN_ID, name: 'Current', status: 'Active', periodStart: '2026-11-02' }, () =>
      trainingPlan(NEW_PLAN_ID, { startDate: '2026-11-02', weeks: [{ weekNumber: 1, status: WeekStatus.Published, days: [] }] }),
    );
    serve(state);
    renderTrainingTab();

    const past = await screen.findByRole('region', { name: 'Past plans' });
    expect(await within(past).findByText('Sep 7 – Sep 20 · 2 weeks')).toBeInTheDocument();
    const timeline = screen.getByRole('region', { name: 'Plan timeline' });
    expect(await within(timeline).findByRole('link', { name: 'Onboarding block · Sep – Sep · 2 wks' })).toBeInTheDocument();
  });
});

describe('Training tab: no plan', () => {
  it('matches templates to the goal and days, beside the training profile', async () => {
    serve(emptyState());
    renderTrainingTab();

    const cards = await screen.findAllByRole('radio');
    expect(cards.map((c) => c.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(cards[0]).toHaveTextContent('Strength base');
    expect(cards[0]).toHaveTextContent('Recommended');
    expect(cards[0]).toHaveTextContent('8 weeks · 5 days · ~35 min');
    expect(cards[0]).toHaveTextContent('Gain muscle');
    expect(cards[1]).not.toHaveTextContent('Recommended');
    expect(cards[1]).toHaveTextContent('~Fitness');
    expect(cards[1]).toHaveTextContent('~3 of 5 days');

    const profile = screen.getByRole('region', { name: 'Eva’s training profile'.replace('’', "'") });
    expect(profile).toHaveTextContent('Yes, it worked');
    expect(profile).toHaveTextContent('Trains now: Regular');
    expect(profile).toHaveTextContent('Knees');
    expect(profile).toHaveTextContent('5× / week');
    expect(screen.getByRole('region', { name: 'Past plans' })).toHaveTextContent('none yet');
  });

  it('creates a draft from the picked template for next Monday', async () => {
    serve(emptyState());
    const bodies = capture('/training/plan-templates/str/instantiate', created);
    const { user } = renderTrainingTab();

    await user.click(await screen.findByRole('button', { name: 'Use “Strength base”' }));

    expect(await screen.findByText('Draft plan created. It starts next Monday.')).toBeInTheDocument();
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'Strength base', startDate: '2026-11-23' }]);
  });

  it('starts a blank plan and opens the editor', async () => {
    serve(emptyState());
    const bodies = capture('/training/plans', created);
    const { user, router } = renderTrainingTab();

    await user.click(await screen.findByRole('button', { name: 'Start blank' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'New training plan', weekCount: 1, startDate: '2026-11-23' }]);
  });

  it('asks to upgrade when templates are not on the plan', async () => {
    serve(emptyState(), { canUsePlanTemplates: false });
    const bodies = capture('/training/plan-templates/str/instantiate', created);
    const { user } = renderTrainingTab();

    await screen.findByRole('radiogroup');
    await user.click(screen.getByRole('button', { name: 'Use “Strength base”' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
  });

  it('shows a coded refusal as a message, not a paywall', async () => {
    serve(emptyState());
    capture('/training/plans', () => problem(403, 'SUBSCRIPTION_REQUIRED'));
    const { user } = renderTrainingTab();

    await user.click(await screen.findByRole('button', { name: 'Start blank' }));

    expect(await screen.findByText('This isn’t part of your plan.'.replace('’', "'"))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the picker to copy from another client', async () => {
    serve(emptyState());
    server.use(http.get(apiUrl('/trainer/clients'), () => HttpResponse.json({ clients: [], totalCount: 0 })));
    const { user } = renderTrainingTab();

    await user.click(await screen.findByRole('button', { name: 'Copy from another client' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('opens the outside-plan paywall when the client turns out to be over the limit', async () => {
    serve(emptyState());
    capture('/training/plans', () => problem(403, 'CLIENT_OVER_PLAN_LIMIT'));
    const { user } = renderTrainingTab();

    await user.click(await screen.findByRole('button', { name: 'Start blank' }));

    expect(await screen.findByRole('dialog', { name: /on a higher plan/ })).toBeInTheDocument();
  });

  it('shows the outside-plan paywall instead of the ways to start', async () => {
    serve(emptyState({ isOutsidePlan: true }));
    renderTrainingTab();

    await screen.findByRole('heading', { name: 'Eva has no training plan yet' });
    expect(screen.queryByRole('button', { name: 'Start blank' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});
