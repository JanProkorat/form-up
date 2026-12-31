/** The Nutrition tab once the client's last plan has ended: what it shows and the four ways to the next plan. */
import { screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GetPlanResponse,
  MeasurementDto,
  NutritionPlanTemplateSummaryDto,
  PlanMeal,
} from '@/api/generated';
import { MealEatenState, MealKind, PrimaryGoal, WeekStatus } from '@/api/generated';
import {
  CLIENT_ID,
  addPlan,
  clientDashboard,
  newClientDetailState,
  nutritionPlan,
  renderNutritionTab,
  serveClientDetail,
  type ClientDetailState,
  type CoachFeatures,
} from '@/test/clientDetail';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

const LAST_ID = '00000000-0000-0000-2756-0000000000c1';
const OPEN_ID = '00000000-0000-0000-2756-0000000000c2';
const NEW_PLAN_ID = '00000000-0000-0000-2756-0000000000c3';
const TEMPLATE_PATH = '/nutrition/plan-templates';

/** Thursday 17 December 2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 17, 12, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

const TEMPLATES: NutritionPlanTemplateSummaryDto[] = [
  { templateId: 'cut', name: 'Cut next', goal: PrimaryGoal.LoseFat, weekCount: 8, avgKcalPerDay: 2100 },
];

function food(itemId: string) {
  return {
    itemId,
    foodExternalId: itemId,
    foodName: itemId,
    amountGrams: 100,
    nutrientValuePer100Grams: { kcal: 100, protein: 10, carbs: 10, fat: 2 },
  };
}

function meal(mealId: string, kind: MealKind, items: string[]): PlanMeal {
  return { mealId, kind, order: 1, foods: items.map(food), recipes: [] };
}

/** Monday of plan week `n`, the plan starting on 9 November. */
const monday = (n: number) => new Date(Date.UTC(2026, 10, 9 + (n - 1) * 7)).toISOString().slice(0, 10);

const log = (mealId: string, week: number, eatenState: MealEatenState, eatenItemIds: string[] = []) => ({
  mealId,
  logDate: monday(week),
  isEaten: eatenState === MealEatenState.Eaten,
  eatenState,
  eatenItemIds,
});

/**
 * Four weeks from Mon 9 Nov to Sun 6 Dec, a breakfast (two items) and a lunch each Monday.
 * Four of eight meals are fully eaten and one is half eaten: 4.5 of 8 is 56 %.
 */
function lastPlan(overrides: GetPlanResponse = {}, weekCount = 4): GetPlanResponse {
  return nutritionPlan(LAST_ID, {
    name: 'Lean cut',
    status: 'Completed',
    startDate: '2026-11-09',
    dateCompleted: '2026-12-06T12:00:00Z',
    weeks: Array.from({ length: weekCount }, (_, index) => ({
      weekNumber: index + 1,
      status: WeekStatus.Published,
      days: [
        {
          dayOfWeek: 1,
          meals: [meal(`w${index + 1}-b`, MealKind.Breakfast, ['x', 'y']), meal(`w${index + 1}-l`, MealKind.Lunch, ['z'])],
        },
      ],
    })),
    mealLogs: [
      log('w1-b', 1, MealEatenState.Eaten),
      log('w1-l', 1, MealEatenState.Eaten),
      log('w2-b', 2, MealEatenState.PartlyEaten, ['x']),
      log('w2-l', 2, MealEatenState.Eaten),
      log('w3-l', 3, MealEatenState.Eaten),
    ],
    ...overrides,
  });
}

function weighIn(measuredAt: Date, weightKg: number, index: number): MeasurementDto {
  return { measurementId: `m-${index}`, measuredAt: measuredAt.toISOString(), weightKg };
}

const WEIGH_INS = [
  weighIn(new Date(2026, 10, 9, 8), 71, 0),
  weighIn(new Date(2026, 10, 23, 8), 70, 1),
  // Late on the last day: a date-only range end would drop it.
  weighIn(new Date(2026, 11, 6, 21), 68.9, 2),
];

interface Options {
  dashboard?: ReturnType<typeof clientDashboard>;
  features?: CoachFeatures;
  status?: 'Completed' | 'Archived';
  periodStart?: string;
  periodEnd?: string | null;
  weekCount?: number;
  detail?: () => GetPlanResponse | number;
  weighIns?: MeasurementDto[];
}

function newState(dashboard: ReturnType<typeof clientDashboard> = {}): ClientDetailState {
  return newClientDetailState({
    dashboard: clientDashboard({ firstName: 'Eva', onboarding: { primaryGoal: PrimaryGoal.LoseFat }, ...dashboard }),
  });
}

/** Serves the page, the templates and the weigh-ins filtered and paged as the backend does. */
function serve(state: ClientDetailState, features: CoachFeatures = {}, weighIns: MeasurementDto[] = WEIGH_INS) {
  serveClientDetail(state, features);
  const periodRequests: URLSearchParams[] = [];
  const templateRequests: string[] = [];
  server.use(
    http.get(apiUrl(TEMPLATE_PATH), ({ request }) => {
      templateRequests.push(request.url);
      return HttpResponse.json({ templates: TEMPLATES, totalCount: 1, page: 1, pageSize: 100 });
    }),
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/measurements`), ({ request }) => {
      const params = new URL(request.url).searchParams;
      const from = params.get('from');
      const to = params.get('to');
      if (from) {
        periodRequests.push(params);
      }
      const inRange = weighIns.filter(
        (w) => (!from || w.measuredAt! >= from) && (!to || w.measuredAt! <= to),
      );
      const page = Number(params.get('page'));
      const pageSize = Number(params.get('pageSize'));
      return HttpResponse.json({
        items: inRange.slice((page - 1) * pageSize, page * pageSize),
        totalCount: inRange.length,
        page,
        pageSize,
      });
    }),
  );
  return { periodRequests, templateRequests };
}

/** A client whose only plan ran from 9 Nov to 6 Dec. */
function serveEnded({
  dashboard,
  features,
  status = 'Completed',
  periodStart = '2026-11-09',
  periodEnd = status === 'Completed' ? '2026-12-06' : null,
  weekCount = 4,
  detail = () => lastPlan(),
  weighIns,
}: Options = {}) {
  const state = newState(dashboard);
  const detailRequests: string[] = [];
  addPlan(
    state,
    {
      planId: LAST_ID,
      name: 'Lean cut',
      status,
      periodStart,
      periodEnd: periodEnd ?? undefined,
      weekCount,
      plannedDailyKcal: 2100,
    },
    () => {
      detailRequests.push(LAST_ID);
      return detail();
    },
  );
  return { state, detailRequests, ...serve(state, features, weighIns) };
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
const editorPath = `/clients/${CLIENT_ID}/nutrition/plans/${NEW_PLAN_ID}`;
const region = (name: string | RegExp) => screen.findByRole('region', { name });
const nextCard = () => region('Time for the next plan');
/** The header's meal plan fact. */
const mealFact = async () =>
  within(await screen.findByTestId('client-header-facts')).getByText('Meal plan').parentElement!;
const way = async (name: string) => within(await nextCard()).findByRole('button', { name });
const WAYS = ['Continue from the last plan', 'From a template', 'From another client', 'From scratch'];

/** Continue needs the plan the walk picked, so wait until it is enabled before clicking it. */
async function continueLast(user: ReturnType<typeof renderNutritionTab>['user']) {
  const button = await way('Continue from the last plan');
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}

/** The one end date every part of the view must agree on. */
async function expectEndedOn6Dec() {
  expect(await within(await nextCard()).findByText(
    '“Lean cut” ended on Dec 6. Eva sees no meals in the app now.',
  )).toBeInTheDocument();
  expect(await within(await mealFact()).findByText('Ended Dec 6')).toBeInTheDocument();
  expect(within(await region('Plan timeline')).getByTitle('No plan · since Dec 7')).toBeInTheDocument();
  const results = await region('How the last plan went');
  expect(await within(results).findByText('Nov 9 – Dec 6 · 56 %')).toBeInTheDocument();
}

describe('Nutrition tab: after the last plan', () => {
  it('says the plan ended and shows how it went', async () => {
    serveEnded();
    renderNutritionTab();

    await expectEndedOn6Dec();
    expect(within(await mealFact()).getByRole('link', { name: 'Meal plan ended Dec 6, open Nutrition' })).toHaveAttribute(
      'href',
      `/clients/${CLIENT_ID}/nutrition`,
    );

    const results = await region('How the last plan went');
    expect(within(results).getByText('of 8 meals ticked off')).toBeInTheDocument();
    expect(within(results).getByText('1 meal partly eaten')).toBeInTheDocument();
    expect(within(results).getByText('Week 1: 2 of 2 meals ticked off')).toBeInTheDocument();
    expect(within(results).getByText('Week 2: 1 of 2 meals ticked off, 1 partly eaten')).toBeInTheDocument();
    expect(within(results).getByText('1+1/2')).toBeInTheDocument();
    expect(within(results).getByRole('link', { name: 'Open plan' })).toHaveAttribute(
      'href',
      `/clients/${CLIENT_ID}/nutrition/plans/${LAST_ID}`,
    );

    expect(screen.getByRole('region', { name: 'Past plans' })).toHaveTextContent('1 plan');
    expect(screen.getByRole('region', { name: /nutrition profile$/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Meal photos and notes' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'This week' })).not.toBeInTheDocument();
  });

  it('shows nothing about partly eaten meals when there are none', async () => {
    serveEnded({ detail: () => lastPlan({ mealLogs: [log('w1-b', 1, MealEatenState.Eaten)] }) });
    renderNutritionTab();

    const results = await region('How the last plan went');
    expect(await within(results).findByText('Week 1: 1 of 2 meals ticked off')).toBeInTheDocument();
    expect(results).not.toHaveTextContent('partly');
    expect(within(results).getByText('1/2')).toBeInTheDocument();
  });

  it('leaves unpublished weeks out of the count', async () => {
    const plan = lastPlan();
    serveEnded({
      detail: () => ({
        ...plan,
        weeks: plan.weeks?.map((week) => (week.weekNumber === 4 ? { ...week, status: WeekStatus.Draft } : week)),
      }),
    });
    renderNutritionTab();

    const results = await region('How the last plan went');
    expect(await within(results).findByText('of 6 meals ticked off')).toBeInTheDocument();
    expect(within(results).getByText('Week 4: nothing planned')).toBeInTheDocument();
  });

  it('ends a plan completed after its planned end on the planned day, everywhere', async () => {
    const { periodRequests } = serveEnded({
      periodEnd: '2026-12-14',
      detail: () => lastPlan({ dateCompleted: '2026-12-14T12:00:00Z' }),
    });
    renderNutritionTab();

    await expectEndedOn6Dec();
    const progress = await region('Is it working?');
    expect(await within(progress).findByTestId('progress-delta')).toHaveTextContent(/^-2\.1 kg$/);
    expect(periodRequests[0].get('to')).toBe(new Date(2026, 11, 6, 23, 59, 59, 999).toISOString());
  });

  it('ends a completed plan with no recorded end on its planned day', async () => {
    serveEnded({ periodEnd: null, detail: () => lastPlan({ dateCompleted: undefined }) });
    renderNutritionTab();

    await expectEndedOn6Dec();
  });

  it('shows no results and asks for no weigh-ins when the plan was completed before its start', async () => {
    const { periodRequests } = serveEnded({
      periodStart: '2026-12-14',
      periodEnd: '2026-12-10',
      detail: () => lastPlan({ startDate: '2026-12-14', dateCompleted: '2026-12-10T12:00:00Z' }),
    });
    renderNutritionTab();

    const results = await region('How the last plan went');
    expect(await within(results).findByText('There are no meals to count in this plan.')).toBeInTheDocument();
    expect(await within(await mealFact()).findByText('Ended Dec 10')).toBeInTheDocument();
    expect(within(await region('Is it working?')).getByRole('status')).toHaveTextContent(/^Nothing to show yet\./);
    expect(periodRequests).toHaveLength(0);
  });

  it('keeps the first-plan screen for a client who never had a plan', async () => {
    serve(newState());
    renderNutritionTab();

    await screen.findByRole('heading', { name: 'Eva has no meal plan yet' });
    expect(screen.queryByRole('region', { name: 'Time for the next plan' })).not.toBeInTheDocument();
    expect(await mealFact()).toHaveTextContent('No plan yet');
  });

  it.each(['Active', 'Draft'])('changes nothing while a plan is %s', async (status) => {
    const { state, periodRequests } = serveEnded();
    addPlan(state, { planId: OPEN_ID, name: 'Current', status, periodStart: '2026-12-07' }, () =>
      nutritionPlan(OPEN_ID, { status, startDate: '2026-12-07', weeks: [] }),
    );
    renderNutritionTab();

    await region('This week');
    expect(within(await region('Is it working?')).getByText('Last 8 weeks')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Time for the next plan' })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/No plan · since/)).not.toBeInTheDocument();
    expect(await mealFact()).not.toHaveTextContent('Ended');
    expect(periodRequests).toHaveLength(0);
  });
});

describe('Nutrition tab: "Is it working?" for the last plan', () => {
  it('covers every week of the plan, without a forecast or a new-plan marker', async () => {
    const { periodRequests } = serveEnded({
      dashboard: { onboarding: { primaryGoal: PrimaryGoal.LoseFat, targetWeightKg: 65 } },
    });
    renderNutritionTab();

    const card = await region('Is it working?');
    expect(within(card).getByText('Last plan')).toBeInTheDocument();
    expect(await within(card).findByTestId('progress-delta')).toHaveTextContent(/^-2\.1 kg$/);
    expect(within(card).getByText('during the last plan')).toBeInTheDocument();
    expect(within(card).queryByTestId('progress-status')).not.toBeInTheDocument();
    const chart = within(card).getByRole('img', {
      name: 'Weight change -2.1 kg during the last plan, with planned kcal a day.',
    });
    expect(within(chart).getAllByTestId('progress-bar')).toHaveLength(4);
    expect(within(chart).getByText('W4')).toBeInTheDocument();
    expect(within(chart).queryByText('W5')).not.toBeInTheDocument();
    expect(within(chart).queryByText('new plan')).not.toBeInTheDocument();
    expect(periodRequests[0].get('from')).toBe(new Date(2026, 10, 9).toISOString());
    expect(periodRequests[0].get('to')).toBe(new Date(2026, 11, 6, 23, 59, 59, 999).toISOString());
  });

  it('keeps a long plan inside the chart and thins its week labels', async () => {
    serveEnded({
      periodStart: '2026-09-14',
      weekCount: 12,
      detail: () => lastPlan({ startDate: '2026-09-14' }, 12),
    });
    renderNutritionTab();

    const chart = await within(await region('Is it working?')).findByRole('img');
    const bars = within(chart).getAllByTestId('progress-bar');
    expect(bars).toHaveLength(12);
    const last = bars[11];
    expect(Number(last.getAttribute('x')) + Number(last.getAttribute('width'))).toBeLessThanOrEqual(400);
    expect(within(chart).getByText('W3')).not.toHaveClass('invisible');
    expect(within(chart).getByText('W2')).toHaveClass('invisible');
  });

  it('loads every weigh-in of the period', async () => {
    const many = Array.from({ length: 150 }, (_, index) =>
      weighIn(new Date(2026, 10, 9, 0, index * 4 * 60), 80 - index / 10, index),
    );
    const { periodRequests } = serveEnded({ weighIns: many });
    renderNutritionTab();

    const card = await region('Is it working?');
    expect(await within(card).findByTestId('progress-delta')).toHaveTextContent(/^-14\.9 kg$/);
    expect(periodRequests.map((params) => [params.get('page'), params.get('pageSize')])).toEqual([
      ['1', '100'],
      ['2', '100'],
    ]);
  });

  it('retries failed weigh-ins and leaves the other cards alone', async () => {
    serveEnded();
    let failing = true;
    server.use(
      http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/measurements`), () =>
        failing
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ items: WEIGH_INS, totalCount: WEIGH_INS.length, page: 1, pageSize: 100 }),
      ),
    );
    const { user } = renderNutritionTab();

    const card = await region('Is it working?');
    const retry = await within(card).findByRole('button', { name: 'Retry' });
    await expectEndedOn6Dec();

    failing = false;
    await user.click(retry);
    expect(await within(card).findByTestId('progress-delta')).toHaveTextContent(/^-2\.1 kg$/);
  });
});

describe('Nutrition tab: an archived last plan', () => {
  const archived = () =>
    lastPlan({ status: 'Archived', dateCompleted: undefined, dateUpdated: '2026-12-06T12:00:00Z' });

  it('takes its end from the plan detail, on the timeline too', async () => {
    serveEnded({ status: 'Archived', detail: archived });
    renderNutritionTab();

    await expectEndedOn6Dec();
    expect(within(await region('Plan timeline')).getByRole('link', { name: /^Lean cut/ })).toBeInTheDocument();
  });

  it('shows no date when its detail fails, and retries', async () => {
    let status: number | undefined = 500;
    const { detailRequests } = serveEnded({ status: 'Archived' });
    // A real server answers late, so every refetch is rendered as pending before it fails again.
    server.use(
      http.get(apiUrl(`/nutrition/plans/${LAST_ID}`), async () => {
        await delay(30);
        detailRequests.push(LAST_ID);
        return status ? new HttpResponse(null, { status }) : HttpResponse.json(archived());
      }),
    );
    const { user } = renderNutritionTab();

    expect(await screen.findByText('“Lean cut” has ended. Eva sees no meals in the app now.')).toBeInTheDocument();
    await waitFor(async () => expect(await mealFact()).toHaveTextContent('—'));
    expect(screen.queryByTitle(/No plan · since/)).not.toBeInTheDocument();
    const results = await region('How the last plan went');
    const retry = await within(results).findByRole('button', { name: 'Retry' });

    // A failed detail must settle, not be asked for again and again.
    const settled = detailRequests.length;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(detailRequests).toHaveLength(settled);

    status = undefined;
    await user.click(retry);
    expect(await within(results).findByText('of 8 meals ticked off')).toBeInTheDocument();
  });
});

describe('Nutrition tab: a completed last plan that does not load', () => {
  it('keeps the date from the list, offers a retry and still continues from it', async () => {
    serveEnded({ detail: () => 500 });
    const bodies = capture(`/nutrition/plans/${LAST_ID}/copy`, created);
    const { user, router } = renderNutritionTab();

    expect(await screen.findByText(/ended on Dec 6\./)).toBeInTheDocument();
    expect(await within(await mealFact()).findByText('Ended Dec 6')).toBeInTheDocument();
    const results = await region('How the last plan went');
    expect(await within(results).findByRole('button', { name: 'Retry' })).toBeInTheDocument();

    await continueLast(user);
    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });
});

describe('Nutrition tab: ways to the next plan', () => {
  const overLimit = () => problem(403, 'CLIENT_OVER_PLAN_LIMIT');
  const paywall = () => screen.findByRole('dialog', { name: /on a higher plan/ });

  it('continues from the last plan as a draft', async () => {
    serveEnded();
    const bodies = capture(`/nutrition/plans/${LAST_ID}/copy`, created);
    const { user, router } = renderNutritionTab();

    await continueLast(user);

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });

  it('creates a draft from a matched template', async () => {
    serveEnded();
    const bodies = capture(`${TEMPLATE_PATH}/cut/instantiate`, created);
    const { user } = renderNutritionTab();

    await user.click(await way('From a template'));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a template' });
    expect(within(dialog).getByRole('link', { name: 'Browse all templates' })).toHaveAttribute('href', '/plan-templates');
    await user.click(await within(dialog).findByRole('button', { name: 'Use “Cut next”' }));

    expect(await screen.findByText('Draft plan created. It starts next Monday.')).toBeInTheDocument();
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'Cut next', startDate: '2026-12-21' }]);
  });

  it('copies a plan of another client', async () => {
    serveEnded();
    serveSourceClient();
    const bodies = capture('/nutrition/plans/source-plan/copy', created);
    const { user, router } = renderNutritionTab();

    await copyFromOtherClient(user);

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID }]);
  });

  it('starts from scratch and opens the editor', async () => {
    serveEnded();
    const bodies = capture('/nutrition/plans', created);
    const { user, router } = renderNutritionTab();

    await user.click(await way('From scratch'));

    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
    expect(bodies).toEqual([{ clientId: CLIENT_ID, name: 'New meal plan', weekCount: 1, startDate: '2026-12-21' }]);
  });

  function serveSourceClient() {
    server.use(
      http.get(apiUrl('/trainer/clients'), () =>
        HttpResponse.json({ clients: [{ publicId: 'other', firstName: 'Petr', lastName: 'Source' }], totalCount: 1 }),
      ),
      http.get(apiUrl('/trainer/clients/other/plans'), () =>
        HttpResponse.json({
          plans: [{ planId: 'source-plan', planType: 'Nutrition', name: 'Source plan', status: 'Active' }],
        }),
      ),
    );
  }

  async function copyFromOtherClient(user: ReturnType<typeof renderNutritionTab>['user']) {
    await user.click(await way('From another client'));
    const dialog = await screen.findByRole('dialog', { name: 'Copy a plan from another client' });
    await user.click(await within(dialog).findByRole('button', { name: /Petr Source/ }));
    await user.click(await within(dialog).findByRole('button', { name: 'Copy' }));
  }

  it('opens the outside-plan paywall when continuing is refused', async () => {
    serveEnded();
    capture(`/nutrition/plans/${LAST_ID}/copy`, overLimit);
    const { user } = renderNutritionTab();

    await continueLast(user);

    expect(await paywall()).toBeInTheDocument();
  });

  it('opens the outside-plan paywall when the template is refused', async () => {
    serveEnded();
    capture(`${TEMPLATE_PATH}/cut/instantiate`, overLimit);
    const { user } = renderNutritionTab();

    await user.click(await way('From a template'));
    await user.click(await screen.findByRole('button', { name: 'Use “Cut next”' }));

    expect(await paywall()).toBeInTheDocument();
  });

  it('opens the outside-plan paywall when copying from another client is refused', async () => {
    serveEnded();
    serveSourceClient();
    capture('/nutrition/plans/source-plan/copy', overLimit);
    const { user } = renderNutritionTab();

    await copyFromOtherClient(user);

    expect(await paywall()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Copy a plan from another client' })).not.toBeInTheDocument();
  });

  it('opens the outside-plan paywall when starting from scratch is refused', async () => {
    serveEnded();
    capture('/nutrition/plans', overLimit);
    const { user } = renderNutritionTab();

    await user.click(await way('From scratch'));

    expect(await paywall()).toBeInTheDocument();
  });

  it('stays on the ended view when the new plan overlaps another', async () => {
    const { state } = serveEnded();
    let listRequests = 0;
    server.use(
      http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/plans`), () => {
        listRequests += 1;
        return HttpResponse.json({ plans: state.plans, canViewNutritionPlans: true });
      }),
    );
    capture('/nutrition/plans', () => problem(409, 'PLAN_OVERLAP'));
    const { user } = renderNutritionTab();

    const scratch = await way('From scratch');
    const before = listRequests;
    await user.click(scratch);

    expect(
      await screen.findByText('The plan’s weeks overlap another plan this client already has.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(listRequests).toBeGreaterThan(before));
    expect(screen.getByRole('region', { name: 'Time for the next plan' })).toBeInTheDocument();
  });

  it('disables all four while one is running', async () => {
    serveEnded();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    capture('/nutrition/plans', async () => {
      await gate;
      return created();
    });
    const { user, router } = renderNutritionTab();

    await user.click(await way('From scratch'));

    for (const name of WAYS) {
      expect(await way(name)).toBeDisabled();
    }
    release();
    await waitFor(() => expect(router.state.location.pathname).toBe(editorPath));
  });

  it('asks to upgrade, without loading templates, when they are not on the plan', async () => {
    const { templateRequests } = serveEnded({ features: { canUsePlanTemplates: false } });
    const { user } = renderNutritionTab();

    await screen.findByText('of 8 meals ticked off');
    await user.click(await way('From a template'));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Start from a template' })).not.toBeInTheDocument();
    expect(templateRequests).toHaveLength(0);
  });

  it('shows the outside-plan paywall instead of the four ways', async () => {
    const { templateRequests } = serveEnded({ dashboard: { isOutsidePlan: true } });
    renderNutritionTab();

    const card = await nextCard();
    expect(within(card).getByRole('region', { name: /on a higher plan/ })).toBeInTheDocument();
    for (const name of WAYS) {
      expect(within(card).queryByRole('button', { name })).not.toBeInTheDocument();
    }
    await screen.findByText('of 8 meals ticked off');
    expect(templateRequests).toHaveLength(0);
  });
});
