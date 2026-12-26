/**
 * Client plan editor (epic #1337): the shared plan editor hosted for one client's plan at
 * /clients/:clientId/nutrition/plans/:planId. Runs against the real harness, no mocked APIs.
 *
 * - Open the seeded plan from the client detail Nutrition tab (read only: never saved or published).
 * - Edit a meal of a fresh plan, Save, reload and see the edit survive.
 * - Publish week 1 of a fresh, future-dated plan.
 * - Drop an ingredient on a locked meal: the plan is real, only its lock fields are rewritten on the way to the page.
 *
 * Every plan the specs create is archived in `finally`, and leftovers of a crashed run are archived
 * before a new one is created. Publishing makes a plan the client's newest Active plan, which
 * client-detail-meal-plan reads, so this file runs in the serial `nutritionist-chat` project after it.
 */
import { request as apiRequest, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { nutritionistTest as test, expect } from '../fixtures/auth';

const NUTRITIONIST_EMAIL = 'qa.nutri@formup.test';
const CLIENT_PROFILE_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SEEDED_PLAN_ID = 'dddddddd-eeee-ffff-0000-111111111111';
const PLAN_NAME_PREFIX = 'QA ClientEditor';
const DAILY_KCAL = 2000;
const INITIAL_GRAMS = 100;
const EDITED_GRAMS = 150;
const DAY_MS = 24 * 60 * 60 * 1000;

interface LoginResponseBody {
  accessToken: string;
}

interface FoodsSearchBody {
  foods?: { foodId?: string; name?: string; nutrientValue?: Record<string, number | null> }[];
}

interface CreatedPlanBody {
  planId?: string;
}

interface PlanDetailBody {
  version?: number;
  weeks?: {
    weekNumber: number;
    status?: string;
    days: { dayOfWeek: number; meals: { foods?: { itemId?: string; amountGrams: number }[] }[] }[];
  }[];
}

interface ClientPlansBody {
  plans?: { planId: string; name: string; planType: string; status: string }[];
}

interface Food {
  foodId: string;
  name: string;
  nutrientValue: Record<string, number | null>;
}

/** The Monday three weeks after the next UTC Monday, as YYYY-MM-DD: never in the past, never next to the seeded plan. */
function futureMonday(): string {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysToNextMonday = (8 - new Date(today).getUTCDay()) % 7 || 7;
  return new Date(today + (daysToNextMonday + 21) * DAY_MS).toISOString().slice(0, 10);
}

async function login(baseURL: string): Promise<string> {
  const password = process.env['QA_SEED_PASSWORD'];
  if (!password) {
    throw new Error('[client-plan-editor] QA_SEED_PASSWORD is not set. Copy .env.test.example to .env.test and fill it in.');
  }
  const api = await apiRequest.newContext({ baseURL });
  try {
    const response = await api.post('/auth/login', { data: { email: NUTRITIONIST_EMAIL, password } });
    if (!response.ok()) {
      throw new Error(`[client-plan-editor] login as qa.nutri returned ${response.status()}.`);
    }
    return ((await response.json()) as LoginResponseBody).accessToken;
  } finally {
    await api.dispose();
  }
}

/** Runs `work` with an authenticated API context, disposing it afterwards. */
async function withApi<T>(baseURL: string, work: (api: APIRequestContext) => Promise<T>): Promise<T> {
  const accessToken = await login(baseURL);
  const api = await apiRequest.newContext({ baseURL, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
  try {
    return await work(api);
  } finally {
    await api.dispose();
  }
}

/** Archives every non-archived "QA ClientEditor" plan of the client, left behind by a crashed run. */
async function archiveLeftovers(api: APIRequestContext): Promise<void> {
  const list = await api.get(`/trainer/clients/${CLIENT_PROFILE_ID}/plans`);
  if (!list.ok()) {
    throw new Error(`[client-plan-editor] GET /trainer/clients/{id}/plans returned ${list.status()}.`);
  }
  const { plans = [] } = (await list.json()) as ClientPlansBody;
  for (const plan of plans) {
    if (plan.planType.toLowerCase().startsWith('nutrition') && plan.name.startsWith(PLAN_NAME_PREFIX) && plan.status !== 'Archived') {
      await api.delete(`/nutrition/plans/${plan.planId}`);
    }
  }
}

async function findFood(api: APIRequestContext): Promise<Food> {
  const search = await api.get('/foods/search?q=Apple');
  const found = ((await search.json()) as FoodsSearchBody).foods?.find((food) => food.foodId && food.name && food.nutrientValue);
  if (!found?.foodId || !found.name || !found.nutrientValue) {
    throw new Error('[client-plan-editor] GET /foods/search?q=Apple returned no food.');
  }
  return { foodId: found.foodId, name: found.name, nutrientValue: found.nutrientValue };
}

/**
 * Creates a one-week plan for the QA client holding one meal with one food on Monday, and returns its id.
 * Without a start date the plan is unranged (no overlap check); with one, it must be a future Monday.
 */
async function createPlan(
  baseURL: string,
  purpose: string,
  startDate?: string,
  lunchFoodCount = 0,
): Promise<{ planId: string; name: string; food: Food }> {
  const name = `${PLAN_NAME_PREFIX} ${purpose} ${Date.now()}`;
  return withApi(baseURL, async (api) => {
    await archiveLeftovers(api);
    const food = await findFood(api);

    const created = await api.post('/nutrition/plans', {
      data: {
        clientId: CLIENT_PROFILE_ID,
        name,
        weekCount: 1,
        globalSettings: { dailyKcal: DAILY_KCAL },
        ...(startDate ? { startDate } : {}),
      },
    });
    if (!created.ok()) {
      throw new Error(`[client-plan-editor] POST /nutrition/plans returned ${created.status()}: ${await created.text()}`);
    }
    const planId = ((await created.json()) as CreatedPlanBody).planId;
    if (!planId) {
      throw new Error('[client-plan-editor] POST /nutrition/plans returned no planId.');
    }

    try {
      // Read the version right before the PUT so the optimistic-concurrency check cannot fail.
      const detail = await api.get(`/nutrition/plans/${planId}`);
      const { version } = (await detail.json()) as PlanDetailBody;
      const update = await api.put(`/nutrition/plans/${planId}`, {
        data: {
          name,
          globalSettings: { dailyKcal: DAILY_KCAL },
          version,
          ...(startDate ? { startDate } : {}),
          supplements: [],
          weeks: [
            {
              weekNumber: 1,
              days: Array.from({ length: 7 }, (_, dayIndex) => ({
                dayOfWeek: dayIndex + 1,
                meals:
                  dayIndex === 0
                    ? [
                        {
                          kind: 'Breakfast',
                          order: 1,
                          foods: [
                            {
                              foodExternalId: food.foodId,
                              foodName: food.name,
                              nutrientValuePer100Grams: food.nutrientValue,
                              amountGrams: INITIAL_GRAMS,
                            },
                          ],
                          recipes: [],
                        },
                        // A Lunch with several ingredients, only when a spec asks for one.
                        ...(lunchFoodCount > 0
                          ? [
                              {
                                kind: 'Lunch',
                                order: 2,
                                foods: Array.from({ length: lunchFoodCount }, () => ({
                                  foodExternalId: food.foodId,
                                  foodName: food.name,
                                  nutrientValuePer100Grams: food.nutrientValue,
                                  amountGrams: INITIAL_GRAMS,
                                })),
                                recipes: [],
                              },
                            ]
                          : []),
                      ]
                    : [],
              })),
            },
          ],
        },
      });
      if (!update.ok()) {
        throw new Error(`[client-plan-editor] PUT /nutrition/plans/${planId} returned ${update.status()}: ${await update.text()}`);
      }
    } catch (error) {
      await api.delete(`/nutrition/plans/${planId}`);
      throw error;
    }
    return { planId, name, food };
  });
}

/** Archives a plan created by a spec. */
async function archivePlan(baseURL: string, planId: string): Promise<void> {
  await withApi(baseURL, (api) => api.delete(`/nutrition/plans/${planId}`));
}

async function readPlan(baseURL: string, planId: string): Promise<PlanDetailBody> {
  return withApi(baseURL, async (api) => {
    const response = await api.get(`/nutrition/plans/${planId}`);
    if (!response.ok()) {
      throw new Error(`[client-plan-editor] GET /nutrition/plans/${planId} returned ${response.status()}.`);
    }
    return (await response.json()) as PlanDetailBody;
  });
}

function editorUrl(planId: string): string {
  return `/clients/${CLIENT_PROFILE_ID}/nutrition/plans/${planId}`;
}

/** Waits for the editor of a plan with one meal on Monday to be on screen. */
async function expectEditorLoaded(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { name })).toBeAttached();
  await expect(page.getByTestId('meal-cell').first()).toBeVisible();
}

interface LockFields {
  clientToday: string;
  mealLocks: Record<string, unknown>[];
}

/** Rewrites the lock fields of the plan response, so a locked meal does not depend on the weekday the test runs on. */
async function withLocks(page: Page, planId: string, locksOf: (mondayBreakfastId: string) => LockFields): Promise<void> {
  await page.route(
    (url) => url.pathname === `/nutrition/plans/${planId}`,
    async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const body = (await response.json()) as { weeks: { days: { meals: { mealId: string }[] }[] }[] };
      const breakfastId = body.weeks[0]?.days[0]?.meals[0]?.mealId;
      if (!breakfastId) {
        throw new Error('[client-plan-editor] the plan has no Monday breakfast.');
      }
      await route.fulfill({ response, json: { ...body, ...locksOf(breakfastId) } });
    },
  );
}

/** `days` after `date`, both YYYY-MM-DD. */
function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Finds the Apple card in the library. */
async function findAppleCard(page: Page, foodName: string): Promise<Locator> {
  const library = page.getByRole('complementary', { name: 'Library' });
  await library.getByRole('tab', { name: 'Ingredients' }).click();
  await page.getByLabel('Search ingredients…').fill(foodName);
  const card = library
    .getByTestId('library-card')
    .filter({ has: page.getByRole('button', { name: `Add ${foodName} to the selected meal`, exact: true }) })
    .first();
  await expect(card).toBeVisible();
  return card;
}

async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('[client-plan-editor] a drag source or target is not visible.');
  }
  return box;
}

/** Drags the card by its top left corner, so its box reaches right of and below the point it is released on. */
async function dropByCorner(page: Page, card: Locator, to: { x: number; y: number }): Promise<void> {
  const from = await boxOf(card);
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 20, { steps: 4 });
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(1);
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(0);
}

test.describe('client plan editor', () => {
  test('"Open editor" on the Nutrition tab opens the seeded plan in the editor', async ({ page }) => {
    await page.goto(`/clients/${CLIENT_PROFILE_ID}/nutrition`);

    const openEditor = page.getByRole('link', { name: 'Open editor' });
    await expect(openEditor).toBeVisible();
    await openEditor.click();

    await expect(page).toHaveURL(new RegExp(`/clients/${CLIENT_PROFILE_ID}/nutrition/plans/${SEEDED_PLAN_ID}$`));
    await expect(page.getByRole('tablist', { name: 'Weeks' })).toBeVisible();
    await expect(page.getByTestId('save-status')).toBeVisible();
  });

  test('an edited meal is saved and survives a reload', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name, food } = await createPlan(origin, 'Save');
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      const monday = page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]');
      await expect(monday).toContainText(food.name);
      await monday.click();

      const item = page.getByTestId('meal-detail').getByTestId('meal-item');
      await expect(item).toHaveCount(1);
      await item.getByLabel(/^Amount of /).fill(String(EDITED_GRAMS));
      await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

      const put = page.waitForResponse(
        (response) => response.url().includes(`/nutrition/plans/${planId}`) && response.request().method() === 'PUT',
      );
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      expect((await put).ok()).toBe(true);
      await expect(page.getByTestId('save-status')).toHaveText('Saved');

      const stored = await readPlan(origin, planId);
      expect(stored.weeks?.[0]?.days.find((day) => day.dayOfWeek === 1)?.meals[0]?.foods?.[0]?.amountGrams).toBe(EDITED_GRAMS);

      await page.reload();
      await expectEditorLoaded(page, name);
      await page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]').click();
      await expect(page.getByTestId('meal-detail').getByTestId('meal-item').getByLabel(/^Amount of /)).toHaveValue(String(EDITED_GRAMS));
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('saving sends the stored item ids, before and after a reload', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Item ids', undefined, 2);
    try {
      const firstMeal = (plan: PlanDetailBody) => plan.weeks?.[0]?.days.find((day) => day.dayOfWeek === 1)?.meals;
      const storedIds = (plan: PlanDetailBody) => (firstMeal(plan) ?? []).flatMap((meal) => (meal.foods ?? []).map((food) => food.itemId));
      const before = storedIds(await readPlan(origin, planId));
      expect(before).toHaveLength(3);
      expect(before.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);

      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      for (const grams of [EDITED_GRAMS, EDITED_GRAMS + 10]) {
        await page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]').click();
        await page.getByTestId('meal-detail').getByTestId('meal-item').getByLabel(/^Amount of /).fill(String(grams));
        const put = page.waitForRequest(
          (request) => request.url().includes(`/nutrition/plans/${planId}`) && request.method() === 'PUT',
        );
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        const body = (await put).postDataJSON() as PlanDetailBody;
        // The edited Breakfast food and the untouched Lunch foods all keep the ids they were stored with.
        expect(storedIds(body)).toEqual(before);
        await expect(page.getByTestId('save-status')).toHaveText('Saved');
        await page.reload();
        await expectEditorLoaded(page, name);
      }

      expect(storedIds(await readPlan(origin, planId))).toEqual(before);
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('the client plan editor offers Add meal and an insert line between meal rows', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Insert line');
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      // One row (Breakfast): no insert line yet, but the always-visible Add meal button is there.
      await expect(page.getByTestId('meal-insert-line')).toHaveCount(0);
      const addMeal = page.getByTestId('add-meal-week');
      await expect(addMeal).toBeVisible();

      await addMeal.click();
      const drawer = page.getByRole('dialog');
      await drawer.getByRole('radio', { name: 'Lunch', exact: true }).click();
      await expect(drawer.getByTestId('add-meal-week-summary')).toHaveText('Will be added to 7 days');
      await drawer.getByRole('button', { name: 'Add meal', exact: true }).click();
      await expect(drawer).toHaveCount(0);

      // Two rows now: a line between them that shows on hover.
      const line = page.getByTestId('meal-insert-line');
      await expect(line).toHaveCount(1);
      await line.hover();
      await expect(line.getByTestId('meal-insert-button')).toHaveCSS('opacity', '1');
      // Monday's breakfast kept its food and its row.
      await expect(page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]')).not.toContainText('Empty');
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('dragging Lunch onto Breakfast moves its contents, and one Undo restores them', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Reorder', undefined, 2);
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      const breakfast = page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]');
      const lunch = page.locator('[data-testid="meal-cell"][data-day="1"][data-row="1"]');
      await expect(lunch).toContainText('2 items');
      await expect(breakfast).not.toContainText('items');

      // Drag Lunch onto Breakfast (the first slot of Monday).
      await lunch.scrollIntoViewIfNeeded();
      const from = await lunch.boundingBox();
      if (!from) {
        throw new Error('[client-plan-editor] the Lunch cell is not visible.');
      }
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 4 });
      // Measured after the drag started: the grid does not reflow while it runs.
      const to = await breakfast.boundingBox();
      if (!to) {
        throw new Error('[client-plan-editor] the Breakfast cell is not visible.');
      }
      const targetX = to.x + to.width / 2;
      const targetY = to.y + to.height / 2;
      await page.mouse.move(targetX, targetY, { steps: 12 });
      // Small moves inside the tile wait for the editor to mark it as the landing slot.
      await expect(async () => {
        await page.mouse.move(targetX - 2, targetY, { steps: 2 });
        await page.mouse.move(targetX, targetY, { steps: 2 });
        await expect(breakfast).toHaveAttribute('data-landing', 'true', { timeout: 500 });
      }).toPass({ timeout: 5000 });
      await page.mouse.up();

      await expect(breakfast).toContainText('2 items');
      await expect(lunch).not.toContainText('items');
      await expect(page.getByTestId('card-drop-dialog')).toHaveCount(0);

      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(lunch).toContainText('2 items');
      await expect(breakfast).not.toContainText('items');
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('an ingredient dropped on a past day or between two days does not land on the open day beside it', async ({
    page,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const startDate = futureMonday();
    const { planId, name, food } = await createPlan(origin, 'Past day drop', startDate);
    try {
      // The client's today is Thursday, so Wednesday is locked and Thursday is open.
      await withLocks(page, planId, () => ({ clientToday: addDays(startDate, 3), mealLocks: [] }));
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);
      const day = (dayOfWeek: number) => page.locator(`[data-testid="meal-cell"][data-day="${dayOfWeek}"][data-row="0"]`);
      await expect(day(3)).toHaveAttribute('data-past', 'true');
      await expect(day(4)).not.toHaveAttribute('data-past', 'true');
      const card = await findAppleCard(page, food.name);

      const wednesday = await boxOf(day(3));
      await dropByCorner(page, card, { x: wednesday.x + wednesday.width - 10, y: wednesday.y + wednesday.height / 2 });
      await expect(day(4)).not.toContainText(food.name);
      await expect(page.getByTestId('save-status')).toHaveText('Saved');

      const thursday = await boxOf(day(4));
      const friday = await boxOf(day(5));
      await dropByCorner(page, card, {
        x: (thursday.x + thursday.width + friday.x) / 2,
        y: thursday.y + thursday.height / 2,
      });
      await expect(day(4)).not.toContainText(food.name);
      await expect(day(5)).not.toContainText(food.name);
      await expect(page.getByTestId('save-status')).toHaveText('Saved');

      // The same drag, released on the open day itself, still lands.
      await dropByCorner(page, card, { x: thursday.x + thursday.width / 2, y: thursday.y + thursday.height / 2 });
      await expect(day(4)).toContainText(food.name);
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('an ingredient dropped on an eaten meal in the Day view does not land on the meal below it', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const startDate = futureMonday();
    const { planId, name, food } = await createPlan(origin, 'Eaten meal drop', startDate, 1);
    try {
      await withLocks(page, planId, (mealId) => ({
        clientToday: startDate,
        mealLocks: [
          {
            mealId,
            weekNumber: 1,
            dayOfWeek: 1,
            date: startDate,
            isLocked: true,
            lockState: 'Eaten',
            isRemovedFromPlan: false,
            mealKind: 'Breakfast',
            eatenItemIds: [],
            eatenSnapshot: [],
          },
        ],
      }));
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);
      await page.getByRole('button', { name: 'Day', exact: true }).click();
      const meals = page.getByTestId('meal-block');
      await expect(meals).toHaveCount(2);
      await expect(meals.nth(0).getByTestId('meal-lock-icon')).toBeVisible();
      await expect(meals.nth(1).getByTestId('meal-item')).toHaveCount(1);
      const card = await findAppleCard(page, food.name);

      const breakfast = await boxOf(meals.nth(0));
      await dropByCorner(page, card, { x: breakfast.x + breakfast.width / 2, y: breakfast.y + breakfast.height - 6 });
      await expect(meals.nth(1).getByTestId('meal-item')).toHaveCount(1);
      await expect(page.getByTestId('save-status')).toHaveText('Saved');

      // The same drag, released on the open meal itself, still lands.
      const lunch = await boxOf(meals.nth(1));
      await dropByCorner(page, card, { x: lunch.x + lunch.width / 2, y: lunch.y + lunch.height / 2 });
      await expect(meals.nth(1).getByTestId('meal-item')).toHaveCount(2);
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('the Plan info tab shows the selected week average per day', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Average');
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);
      await page.getByRole('tab', { name: 'Plan info' }).click();

      const card = page.getByTestId('info-week-average');
      await expect(card).toBeVisible();
      await expect(card).toContainText('Week 1 · avg per day');
      await expect(card.getByTestId('info-average-kcal')).toHaveText(/[1-9]/);
      for (const key of ['protein', 'carbs', 'fat', 'fiber']) {
        await expect(card.getByTestId(`info-average-${key}`)).toBeVisible();
      }
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('"Publish week 1" turns a draft week into a published one', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Publish', futureMonday());
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      const weekTab = page.getByRole('tab', { name: /Week 1.*draft/ });
      await expect(weekTab).toBeVisible();

      const publish = page.waitForResponse(
        (response) => response.url().includes(`/nutrition/plans/${planId}`) && response.url().includes('publish') && response.request().method() === 'POST',
      );
      await page.getByRole('button', { name: 'Publish week 1' }).click();
      expect((await publish).ok()).toBe(true);

      await expect(page.getByRole('tab', { name: /Week 1.*published/ })).toBeVisible();

      await page.reload();
      await expectEditorLoaded(page, name);
      await expect(page.getByRole('tab', { name: /Week 1.*published/ })).toBeVisible();
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test('deleting a plan with unsaved edits goes back to Nutrition without the leave prompt', async ({ page, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    const { planId, name } = await createPlan(origin, 'Delete', futureMonday());
    try {
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, name);

      await page.locator('[data-testid="meal-cell"][data-day="1"][data-row="0"]').click();
      await page.getByTestId('meal-detail').getByTestId('meal-item').getByLabel(/^Amount of /).fill(String(EDITED_GRAMS));
      await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

      await page.getByTestId('plan-actions-trigger').click();
      await page.getByRole('menuitem', { name: 'Delete plan' }).click();
      await page.getByTestId('delete-plan-dialog').getByRole('button', { name: 'Delete plan' }).click();

      await expect(page).toHaveURL(new RegExp(`/clients/${CLIENT_PROFILE_ID}/nutrition$`));
      await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toHaveCount(0);
    } finally {
      await archivePlan(origin, planId);
    }
  });

  test.describe('library Templates tab', () => {
    const templateBase = { weekCount: 4, usedBy: 0, visibility: 'Private', isOwnedByCurrentUser: true, version: 1, dateCreated: '2026-01-01T00:00:00Z' };
    const stubTemplates = [
      { ...templateBase, templateId: '00000000-0000-0000-1425-0000000000c1', name: 'QA Maintenance', goal: 'Maintain', dietaryStyle: 'Standard', avgKcalPerDay: 2600 },
      { ...templateBase, templateId: '00000000-0000-0000-1425-0000000000c2', name: 'QA Lean cut', goal: 'LoseFat', dietaryStyle: 'Standard', avgKcalPerDay: 2200 },
      { ...templateBase, templateId: '00000000-0000-0000-1425-0000000000c3', name: 'QA Vegetarian cut', goal: 'LoseFat', dietaryStyle: 'Vegetarian', avgKcalPerDay: 1950 },
      { ...templateBase, templateId: '00000000-0000-0000-1425-0000000000c4', name: 'QA Bulk', goal: 'GainMuscle', dietaryStyle: 'Standard', avgKcalPerDay: 3100 },
      { ...templateBase, templateId: '00000000-0000-0000-1425-0000000000c5', name: 'QA Endurance', goal: 'Performance', dietaryStyle: 'Vegan', avgKcalPerDay: 2800 },
    ];

    async function openTemplatesTab(page: Page, planId: string, planName: string): Promise<void> {
      await page.route(/\/nutrition\/plan-templates(\?.*)?$/, async (route) => {
        const goal = new URL(route.request().url()).searchParams.get('goal');
        const templates = goal ? stubTemplates.filter((entry) => entry.goal === goal) : stubTemplates;
        await route.fulfill({ json: { templates, totalCount: templates.length, page: 1, pageSize: 100 } });
      });
      await page.goto(editorUrl(planId));
      await expectEditorLoaded(page, planName);
      await page.getByRole('complementary', { name: 'Library' }).getByRole('tab', { name: /^Templates/ }).click();
      await expect(page.getByTestId('template-card')).toHaveCount(stubTemplates.length);
    }

    test('the search field sits in the same place on Recipes, Ingredients and Templates', async ({ page, baseURL }) => {
      const origin = baseURL ?? 'http://localhost:5173';
      const { planId, name } = await createPlan(origin, 'TemplatesLayout');
      try {
        await openTemplatesTab(page, planId, name);
        const panel = page.getByRole('complementary', { name: 'Library' });
        const templatesBox = await panel.getByTestId('templates-search').boundingBox();
        await panel.getByRole('tab', { name: /^Recipes/ }).click();
        const recipesBox = await panel.getByLabel('Search recipes…').boundingBox();
        await panel.getByRole('tab', { name: /^Ingredients/ }).click();
        const ingredientsBox = await panel.getByLabel('Search ingredients…').boundingBox();
        expect(templatesBox).not.toBeNull();
        expect(recipesBox).not.toBeNull();
        expect(ingredientsBox).not.toBeNull();
        expect(templatesBox).toEqual(recipesBox);
        expect(ingredientsBox).toEqual(recipesBox);
      } finally {
        await archivePlan(origin, planId);
      }
    });

    test('goal, diet and kcal filters narrow the templates, persist across tabs and clear restores them', async ({ page, baseURL }) => {
      const origin = baseURL ?? 'http://localhost:5173';
      const { planId, name } = await createPlan(origin, 'TemplatesFilter');
      try {
        await openTemplatesTab(page, planId, name);
        const panel = page.getByRole('complementary', { name: 'Library' });
        const cards = panel.getByTestId('template-card');
        await panel.getByRole('button', { name: 'Filters' }).click();
        const filters = page.getByTestId('library-filters');

        await filters.getByRole('button', { name: 'Gain muscle', exact: true }).click();
        await expect(cards).toHaveCount(1);
        await expect(cards.first()).toContainText('QA Bulk');
        await expect(panel.getByTestId('library-filter-count')).toHaveText('1');
        await filters.getByRole('button', { name: 'Gain muscle', exact: true }).click();
        await expect(cards).toHaveCount(stubTemplates.length);

        await filters.getByRole('button', { name: 'Vegetarian', exact: true }).click();
        await expect(cards).toHaveCount(1);
        await expect(cards.first()).toContainText('QA Vegetarian cut');
        await filters.getByTestId('library-filters-clear').click();

        await filters.getByTestId('template-filter-kcal-min').fill('2000');
        await filters.getByTestId('template-filter-kcal-max').fill('2700');
        await expect(cards).toHaveCount(2);
        await expect(cards.filter({ hasText: 'QA Lean cut' })).toHaveCount(1);
        await expect(cards.filter({ hasText: 'QA Maintenance' })).toHaveCount(1);
        await expect(panel.getByTestId('library-filter-count')).toHaveText('1');

        // Filters survive switching to another tab and back.
        await page.keyboard.press('Escape');
        await panel.getByRole('tab', { name: /^Recipes/ }).click();
        await panel.getByRole('tab', { name: /^Templates/ }).click();
        await expect(cards).toHaveCount(2);
        await expect(panel.getByTestId('library-filter-count')).toHaveText('1');

        // Nothing matches: empty state with a clear action.
        await panel.getByRole('button', { name: 'Filters' }).click();
        await page.getByTestId('library-filters').getByRole('button', { name: 'Vegan', exact: true }).click();
        await expect(cards).toHaveCount(0);
        await expect(panel.getByTestId('templates-empty')).toBeVisible();
        await page.keyboard.press('Escape');
        await panel.getByTestId('templates-empty-clear').click();
        await expect(cards).toHaveCount(stubTemplates.length);
        await expect(panel.getByTestId('library-filter-count')).toHaveCount(0);
      } finally {
        await archivePlan(origin, planId);
      }
    });
  });
});
