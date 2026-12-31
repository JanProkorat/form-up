/** The Training tab once the client's last plan has ended: what it shows and the four ways to the next plan. */
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetTrainingPlanResponse, SessionExecutionDto, TrainingPlanTemplateSummaryDto } from '@/api/generated';
import { SessionResultStatus, TrainingTemplateGoal, WeekStatus } from '@/api/generated';
import {
  CLIENT_ID,
  addTrainingPlan,
  clientDashboard,
  newClientDetailState,
  renderFormsTab,
  renderTrainingTab,
  serveClientDetail,
  trainingPlan,
  type ClientDetailState,
  type CoachFeatures,
} from '@/test/clientDetail';
import { ACTIVE_PLAN_ID, TRAINING_NOW, activePlan, exercise } from '@/test/clientTraining';
import { delay } from 'msw';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

const LAST_ID = '00000000-0000-0000-2755-0000000000c1';
const OLDER_ID = '00000000-0000-0000-2755-0000000000c2';
const NEW_PLAN_ID = '00000000-0000-0000-2755-0000000000c3';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TRAINING_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const TEMPLATES: TrainingPlanTemplateSummaryDto[] = [
  { templateId: 'str', name: 'Strength next', goal: TrainingTemplateGoal.GainMuscle, weekCount: 8, daysPerWeek: 5 },
];

/** Six published weeks from 28 Sep with a squat on Monday and a session on Wednesday; nine of twelve done. */
function lastPlan(overrides: GetTrainingPlanResponse = {}): GetTrainingPlanResponse {
  const numbers = [1, 2, 3, 4, 5, 6];
  const executions: SessionExecutionDto[] = numbers.map((n) => {
    const set = { setNumber: 1, actualReps: 5, actualWeightKg: 55 + n * 5, plannedWeightKg: 55 + n * 5 };
    return {
      sessionId: `${n}-mon`,
      status: SessionResultStatus.Done,
      completedDate: '2026-10-05',
      notes: n === 6 ? 'Squats felt light.' : undefined,
      completedSetsByExerciseInstance: { [`i${n}`]: [1] },
      loggedSetsByExerciseInstance: { [`i${n}`]: [set] },
    };
  });
  return trainingPlan(LAST_ID, {
    name: 'Strength base',
    status: 'Completed',
    startDate: '2026-09-28',
    dateCompleted: '2026-11-08T12:00:00Z',
    weeks: numbers.map((weekNumber) => ({
      weekNumber,
      status: WeekStatus.Published,
      days: [
        {
          dayOfWeek: 1,
          sessions: [
            {
              sessionId: `${weekNumber}-mon`,
              name: 'Lower',
              standaloneExercises: [exercise(`i${weekNumber}`, 'ex-squat', 'Back squat')],
            },
          ],
        },
        { dayOfWeek: 3, sessions: [{ sessionId: `${weekNumber}-wed`, name: 'Upper' }] },
      ],
    })),
    sessionExecutions: [
      ...executions,
      ...[1, 2, 3].map((n) => ({ sessionId: `${n}-wed`, status: SessionResultStatus.Done })),
    ],
    ...overrides,
  });
}

function newState(dashboard: ReturnType<typeof clientDashboard> = {}): ClientDetailState {
  return newClientDetailState({
    dashboard: clientDashboard({ firstName: 'Eva', canViewTrainingPlans: true, ...dashboard }),
  });
}

interface Options {
  dashboard?: ReturnType<typeof clientDashboard>;
  features?: CoachFeatures;
  detail?: () => GetTrainingPlanResponse | number;
  status?: 'Completed' | 'Archived';
}

/** A client whose only plan ended on Sunday 8 Nov; today is 19 Nov. */
function serveEnded({ dashboard, features, detail = () => lastPlan(), status = 'Completed' }: Options = {}) {
  const state = newState(dashboard);
  const detailRequests = addTrainingPlan(
    state,
    {
      planId: LAST_ID,
      name: 'Strength base',
      status,
      periodStart: '2026-09-28',
      periodEnd: status === 'Completed' ? '2026-11-08' : undefined,
    },
    detail,
  );
  serve(state, features);
  return { state, detailRequests };
}

function serve(state: ClientDetailState, features: CoachFeatures = {}) {
  serveClientDetail(state, features);
  server.use(http.get(apiUrl('/training/plan-templates'), () => HttpResponse.json({ templates: TEMPLATES, totalCount: 1 })));
}

function capture(path: string, answer: () => Response | Promise<Response>) {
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
const region = (name: string) => screen.findByRole('region', { name });
const nextCard = () => region('Time for the next plan');
/** The header's training plan fact. */
const trainingFact = async () =>
  within(await screen.findByTestId('client-header-facts')).getByText('Training plan').parentElement!;
const way = async (name: string) => within(await nextCard()).findByRole('button', { name });
const WAYS = ['Continue from the last plan', 'From a template', 'From another client', 'From scratch'];

/** Continue needs the plan the walk picked, so wait until it is enabled before clicking it. */
async function continueLast(user: ReturnType<typeof renderTrainingTab>['user']) {
  const button = await way('Continue from the last plan');
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}

describe('Training tab: after the last plan', () => {
  it('says the plan ended and shows how it went', async () => {
    serveEnded();
    renderTrainingTab();

    expect(await within(await nextCard()).findByText(
      '“Strength base” ended on Nov 8. Eva sees no training in the app now.',
    )).toBeInTheDocument();
    expect(await within(await trainingFact()).findByText('Ended Nov 8')).toBeInTheDocument();

    const timeline = await region('Plan timeline');
    expect(within(timeline).getByTitle('No plan · since Nov 9')).toBeInTheDocument();

    const results = await region('How the last plan went');
    expect(await within(results).findByText('of 12 sessions done')).toBeInTheDocument();
    expect(within(results).getByText('Sep 28 – Nov 8 · 75 %')).toBeInTheDocument();
    expect(within(results).getByText('Week 1: 2 of 2 done')).toBeInTheDocument();
    expect(within(results).getByText('Week 6: 1 of 2 done')).toBeInTheDocument();
    expect(within(results).getByRole('link', { name: 'Open plan' })).toHaveAttribute(
      'href',
      `/clients/${CLIENT_ID}/training/${LAST_ID}`,
    );

    const progress = await region('Is it working?');
    expect(within(progress).getByText('Last plan')).toBeInTheDocument();
    expect(within(progress).getByText('Week 1: planned 60 kg, logged 60 kg')).toBeInTheDocument();
    expect(within(progress).getByText('Week 6: planned 85 kg, logged 85 kg')).toBeInTheDocument();

    expect(screen.getByRole('region', { name: 'Past plans' })).toHaveTextContent('1 plan');
    expect(screen.getByRole('region', { name: "Eva's training profile" })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Notes from Eva' })).toHaveTextContent('Squats felt light.');
    expect(screen.queryByRole('region', { name: 'This week' })).not.toBeInTheDocument();
  });

  it('keeps the first-plan screen for a client who never had a plan', async () => {
    serve(newState());
    renderTrainingTab();

    await screen.findByRole('heading', { name: 'Eva has no training plan yet' });
    expect(screen.queryByRole('region', { name: 'Time for the next plan' })).not.toBeInTheDocument();
    expect(await trainingFact()).toHaveTextContent('No plan yet');
  });

  it('changes nothing while a plan is open', async () => {
    const { state } = serveEnded();
    addTrainingPlan(state, { planId: ACTIVE_PLAN_ID, name: 'Current', status: 'Active', periodStart: '2026-11-02' }, () =>
      activePlan(),
    );
    renderTrainingTab();

    await region('This week');
    expect(await within(await trainingFact()).findByText('Week 3 of 8')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Time for the next plan' })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/No plan · since/)).not.toBeInTheDocument();
  });

  it('keeps the header fact while only a draft is open', async () => {
    const { state } = serveEnded();
    addTrainingPlan(state, { planId: ACTIVE_PLAN_ID, name: 'Next', status: 'Draft' }, () =>
      activePlan({ status: 'Draft' }),
    );
    renderTrainingTab();

    await region('This week');
    expect(await trainingFact()).toHaveTextContent('No plan yet');
    expect(screen.queryByRole('region', { name: 'Time for the next plan' })).not.toBeInTheDocument();
  });

  it('adds the year to dates of an earlier year', async () => {
    const state = newState();
    addTrainingPlan(
      state,
      { planId: LAST_ID, name: 'Strength base', status: 'Completed', periodStart: '2025-09-29', periodEnd: '2025-11-09' },
      () => lastPlan({ startDate: '2025-09-29', dateCompleted: '2025-11-09T12:00:00Z' }),
    );
    serve(state);
    renderTrainingTab();

    expect(await within(await trainingFact()).findByText('Ended Nov 9, 2025')).toBeInTheDocument();
    expect(await screen.findByText(/ended on Nov 9, 2025\./)).toBeInTheDocument();
    expect(screen.getByTitle('No plan · since Nov 10, 2025')).toBeInTheDocument();
    expect(await screen.findByText('Sep 29, 2025 – Nov 9, 2025 · 75 %')).toBeInTheDocument();
  });

  it('refreshes the last plan after a reconnect', async () => {
    const { detailRequests } = serveEnded();
    const { realtime } = renderTrainingTab();
    await screen.findByText('of 12 sessions done');
    const loaded = detailRequests.length;

    act(() => realtime.reconnect());

    await waitFor(() => expect(detailRequests.length).toBeGreaterThan(loaded));
  });
});

describe('Training tab: an archived last plan', () => {
  const archived = () => lastPlan({ status: 'Archived', dateCompleted: undefined, dateUpdated: '2026-11-08T12:00:00Z' });

  it('takes its end from the plan detail, on the timeline too', async () => {
    serveEnded({ status: 'Archived', detail: archived });
    renderTrainingTab();

    expect(await within(await trainingFact()).findByText('Ended Nov 8')).toBeInTheDocument();
    const timeline = await region('Plan timeline');
    expect(await within(timeline).findByRole('link', { name: /^Strength base/ })).toBeInTheDocument();
    expect(within(timeline).getByTitle('No plan · since Nov 9')).toBeInTheDocument();
  });

  it('wins over an older completed plan when it ran', async () => {
    const { state } = serveEnded({ status: 'Archived', detail: archived });
    addTrainingPlan(
      state,
      { planId: OLDER_ID, name: 'Older block', status: 'Completed', periodStart: '2026-08-03', periodEnd: '2026-09-27' },
      () => lastPlan({ planId: OLDER_ID, startDate: '2026-08-03' }),
    );
    renderTrainingTab();

    expect(await screen.findByText(/“Strength base” ended on Nov 8\./)).toBeInTheDocument();
  });

  it('shows no date when its detail fails, and retries', async () => {
    let status: number | undefined = 500;
    const { detailRequests } = serveEnded({ status: 'Archived', detail: () => status ?? archived() });
    // A real server answers late, so every refetch is rendered as pending before it fails again.
    server.use(
      http.get(apiUrl(`/training/plans/${LAST_ID}`), async () => {
        await delay(30);
        detailRequests.push(LAST_ID);
        return status ? new HttpResponse(null, { status }) : HttpResponse.json(archived());
      }),
    );
    const bodies = capture('/training/plans', created);
    const { user, router } = renderTrainingTab();

    expect(await screen.findByText('“Strength base” has ended. Eva sees no training in the app now.')).toBeInTheDocument();
    await waitFor(async () => expect(await trainingFact()).toHaveTextContent('—'));
    expect(screen.queryByTitle(/No plan · since/)).not.toBeInTheDocument();
    const results = await region('How the last plan went');
    const retry = await within(results).findByRole('button', { name: 'Retry' });

    // A failed detail must settle, not be asked for again and again.
    const settled = detailRequests.length;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(detailRequests).toHaveLength(settled);

    status = undefined;
    await user.click(retry);
    expect(await within(results).findByText('of 12 sessions done')).toBeInTheDocument();

    await user.click(await way('From scratch'));
    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toHaveLength(1);
  });
});

describe('Training tab: a last plan that does not load', () => {
  it('keeps the date from the list, offers a retry and still continues from it', async () => {
    serveEnded({ detail: () => 500 });
    const bodies = capture(`/training/plans/${LAST_ID}/copy`, created);
    const { user, router } = renderTrainingTab();

    expect(await screen.findByText(/ended on Nov 8\./)).toBeInTheDocument();
    expect(await within(await trainingFact()).findByText('Ended Nov 8')).toBeInTheDocument();
    const results = await region('How the last plan went');
    expect(await within(results).findByRole('button', { name: 'Retry' })).toBeInTheDocument();

    await continueLast(user);
    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });
});

describe('Training header: after the last plan', () => {
  it('needs no plan detail for a completed plan', async () => {
    const { detailRequests } = serveEnded();
    server.use(http.get(apiUrl('/trainer/questionnaires'), () => HttpResponse.json({ questionnaires: [] })));
    renderFormsTab();

    expect(await within(await trainingFact()).findByText('Ended Nov 8')).toBeInTheDocument();
    expect(detailRequests).toHaveLength(0);
  });
});

describe('Training tab: ways to the next plan', () => {
  it('continues from the last plan as a draft', async () => {
    serveEnded();
    const bodies = capture(`/training/plans/${LAST_ID}/copy`, created);
    const { user, router } = renderTrainingTab();

    await continueLast(user);

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });

  it('creates a draft from a matched template', async () => {
    serveEnded();
    const bodies = capture('/training/plan-templates/str/instantiate', created);
    const { user } = renderTrainingTab();

    await user.click(await way('From a template'));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a template' });
    expect(within(dialog).getByRole('link', { name: 'Browse all templates' })).toHaveAttribute('href', '/training-templates');
    await user.click(await within(dialog).findByRole('button', { name: 'Use “Strength next”' }));

    expect(await screen.findByText('Draft plan created. It starts next Monday.')).toBeInTheDocument();
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'Strength next', startDate: '2026-11-23' }]);
  });

  it('opens the picker to copy from another client', async () => {
    serveEnded();
    server.use(http.get(apiUrl('/trainer/clients'), () => HttpResponse.json({ clients: [], totalCount: 0 })));
    const { user } = renderTrainingTab();

    await user.click(await way('From another client'));

    expect(await screen.findByRole('dialog', { name: 'Copy a plan from another client' })).toBeInTheDocument();
  });

  it('starts from scratch and opens the editor', async () => {
    serveEnded();
    const bodies = capture('/training/plans', created);
    const { user, router } = renderTrainingTab();

    await user.click(await way('From scratch'));

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'New training plan', weekCount: 1, startDate: '2026-11-23' }]);
  });

  it('disables all four while one is running', async () => {
    serveEnded();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    capture('/training/plans', async () => {
      await gate;
      return created();
    });
    const { user, router } = renderTrainingTab();

    await user.click(await way('From scratch'));

    for (const name of WAYS) {
      expect(await way(name)).toBeDisabled();
    }
    release();
    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
  });

  it('opens the outside-plan paywall when the client turns out to be over the limit', async () => {
    serveEnded();
    capture(`/training/plans/${LAST_ID}/copy`, () => problem(403, 'CLIENT_OVER_PLAN_LIMIT'));
    const { user } = renderTrainingTab();

    await continueLast(user);

    expect(await screen.findByRole('dialog', { name: /on a higher plan/ })).toBeInTheDocument();
  });

  it('shows a refused copy as a message, not a paywall', async () => {
    serveEnded();
    capture(`/training/plans/${LAST_ID}/copy`, () => problem(403, 'SUBSCRIPTION_REQUIRED'));
    const { user } = renderTrainingTab();

    await continueLast(user);

    expect(await screen.findByText("This isn't part of your plan.")).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks to upgrade when templates are not on the plan', async () => {
    serveEnded({ features: { canUsePlanTemplates: false } });
    const bodies = capture('/training/plan-templates/str/instantiate', created);
    const { user } = renderTrainingTab();

    await user.click(await way('From a template'));
    await user.click(await screen.findByRole('button', { name: 'Use “Strength next”' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Start from a template' })).not.toBeInTheDocument());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
  });

  it('retries a template list that failed, leaving the other ways usable', async () => {
    serveEnded();
    let fail = true;
    server.use(
      http.get(apiUrl('/training/plan-templates'), () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ templates: TEMPLATES, totalCount: 1 }),
      ),
    );
    const { user } = renderTrainingTab();

    await user.click(await way('From a template'));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a template' });
    const retry = await within(dialog).findByRole('button', { name: 'Retry' });
    fail = false;
    await user.click(retry);

    expect(await within(dialog).findByRole('radio', { name: /Strength next/ })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(await way('From scratch')).toBeEnabled();
  });

  it('shows the outside-plan paywall instead of the four ways', async () => {
    serveEnded({ dashboard: { isOutsidePlan: true } });
    let templateRequests = 0;
    server.use(
      http.get(apiUrl('/training/plan-templates'), () => {
        templateRequests += 1;
        return HttpResponse.json({ templates: [] });
      }),
    );
    renderTrainingTab();

    const card = await nextCard();
    expect(within(card).getByRole('region', { name: /on a higher plan/ })).toBeInTheDocument();
    for (const name of WAYS) {
      expect(within(card).queryByRole('button', { name })).not.toBeInTheDocument();
    }
    await screen.findByText('of 12 sessions done');
    expect(templateRequests).toBe(0);
  });
});
