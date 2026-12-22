/**
 * Client training plan editor (#2717): the real-backend journey at /clients/:clientId/training/:planId.
 * Add a session from the library, publish its week, take it back to draft. Everything else about the
 * editor (locks, refusals, dialogs) is covered by the component tests.
 *
 * Uses the QA trainer's Client 3, who has no seeded training plan, and a plan that starts weeks ahead.
 * The plan is deleted in `finally`; leftovers of a crashed run are deleted first.
 */
import { request as apiRequest, type APIRequestContext } from '@playwright/test';
import { trainerTest as test, expect } from '../fixtures/auth';

const TRAINER_EMAIL = 'qa.trainer@formup.test';
const CLIENT_PROFILE_ID = '77777777-7777-7777-aaaa-000000000001';
const PLAN_NAME_PREFIX = 'QA TrainingEditor';
const DAY_MS = 24 * 60 * 60 * 1000;

interface PlanDetailBody {
  weeks?: { weekNumber: number; status?: string; days?: { dayOfWeek: number; sessions?: unknown[] }[] }[];
}

interface ClientPlansBody {
  plans?: { planId: string; name: string; planType: string }[];
}

/** The Monday three weeks after the next UTC Monday, as YYYY-MM-DD. */
function futureMonday(): string {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysToNextMonday = (8 - new Date(today).getUTCDay()) % 7 || 7;
  return new Date(today + (daysToNextMonday + 21) * DAY_MS).toISOString().slice(0, 10);
}

async function signIn(baseURL: string): Promise<APIRequestContext> {
  const password = process.env['QA_SEED_PASSWORD'];
  if (!password) {
    throw new Error('[client-training-plan-editor] QA_SEED_PASSWORD is not set.');
  }
  const anonymous = await apiRequest.newContext({ baseURL });
  try {
    const response = await anonymous.post('/auth/login', { data: { email: TRAINER_EMAIL, password } });
    if (!response.ok()) {
      throw new Error(`[client-training-plan-editor] login as qa.trainer returned ${response.status()}.`);
    }
    const { accessToken } = (await response.json()) as { accessToken: string };
    return await apiRequest.newContext({ baseURL, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
  } finally {
    await anonymous.dispose();
  }
}

async function deleteLeftovers(api: APIRequestContext): Promise<void> {
  const list = await api.get(`/trainer/clients/${CLIENT_PROFILE_ID}/plans`);
  const { plans = [] } = (await list.json()) as ClientPlansBody;
  for (const plan of plans) {
    if (plan.planType.toLowerCase().startsWith('training') && plan.name.startsWith(PLAN_NAME_PREFIX)) {
      await api.delete(`/training/plans/${plan.planId}`);
    }
  }
}

async function weekOne(api: APIRequestContext, planId: string) {
  const response = await api.get(`/training/plans/${planId}`);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as PlanDetailBody).weeks?.find((week) => week.weekNumber === 1);
}

test('a week is filled from the library, published and taken back to draft', async ({ page, baseURL }) => {
  const api = await signIn(baseURL ?? 'http://localhost:5173');
  let planId: string | undefined;
  try {
    await deleteLeftovers(api);
    const name = `${PLAN_NAME_PREFIX} ${Date.now()}`;
    const created = await api.post('/training/plans', {
      data: { clientId: CLIENT_PROFILE_ID, name, weekCount: 2, startDate: futureMonday(), trainingDays: [1, 3] },
    });
    expect(created.ok(), await created.text()).toBe(true);
    planId = ((await created.json()) as { planId: string }).planId;

    await page.goto(`/clients/${CLIENT_PROFILE_ID}/training/${planId}`);
    await expect(page.getByRole('heading', { name })).toBeAttached();

    await page.getByRole('tab', { name: 'Library' }).click();
    await page.getByTestId('day-1-1').getByRole('button', { name: 'Select week 1, Mon' }).click({ position: { x: 8, y: 8 } });
    await page.getByTestId('library-session').first().getByRole('button', { name: /^Add / }).click();
    await expect(page.getByTestId('day-1-1').getByTestId('template-session-chip')).toHaveCount(1);

    // Publishing saves the new session first.
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByRole('menuitem', { name: /^.*Week 1/ }).click();
    await expect(page.getByText('Week 1 is published.', { exact: true })).toBeVisible();
    const published = await weekOne(api, planId);
    expect(published?.status).toBe('Published');
    expect(published?.days?.find((day) => day.dayOfWeek === 1)?.sessions).toHaveLength(1);

    await page.getByTestId('plan-actions-trigger').click();
    await page.getByRole('menuitem', { name: 'Unpublish week 1' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Back to draft' }).click();
    await expect(page.getByRole('button', { name: 'Publish week 1' })).toBeVisible();
    expect((await weekOne(api, planId))?.status).toBe('Draft');
  } finally {
    if (planId) {
      await api.delete(`/training/plans/${planId}`);
    }
    await api.dispose();
  }
});
