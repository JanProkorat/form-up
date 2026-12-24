/** Helpers for the training template editor's drag specs: real pointer moves, a new template, chip names. */
import { randomUUID } from 'node:crypto';
import { expect, request as apiRequest, type Locator, type Page } from '@playwright/test';

const TRAINER_EMAIL = 'qa.trainer@formup.test';
const WEEK_COUNT = 8;
/** The editor's first load takes over 5 s on a slow machine. */
const EDITOR_LOAD_MS = 20_000;

export interface DragOptions {
  /** Holds Alt from before the press until after the release, so a session chip drop copies. */
  alt?: boolean;
  /** Waits for this to be visible instead of the dashed outline on the target: the insertion line of a move. */
  line?: Locator;
  /** Runs while the drag is held over the target, before the release. */
  whileHeld?: () => Promise<void>;
}

/**
 * Presses on `source`, moves to `point` in steps, waits until `target` shows the dashed drop outline (or `options.line`
 * is visible), runs `whileHeld`, then releases. The wait matters: the highlight follows the pointer a moment later, and
 * the path crosses other drop zones, so an immediate release can still hold one of those.
 */
export async function dragTo(page: Page, source: Locator, target: Locator, point: () => Promise<{ x: number; y: number }>, options: DragOptions = {}) {
  // Under load the previous drop takes a while to settle, and a highlight still on screen would pass for this drag's.
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(0);
  await expect(page.locator('[data-drop-hint]')).toHaveCount(0);
  if (options.alt) {
    await page.keyboard.down('Alt');
  }
  try {
    await startDrag(page, source);
    const destination = await point();
    await page.mouse.move(destination.x, destination.y, { steps: 20 });
    // Under load @dnd-kit can miss the last moves: nudge the pointer a pixel to re-run its collision check.
    const shown = async (timeout?: number) => {
      if (options.line) {
        await expect(options.line).toBeVisible({ timeout });
      } else {
        await expect(target).toHaveAttribute('data-drop-hint', '', { timeout });
      }
    };
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        await shown(1500);
        break;
      } catch {
        await page.mouse.move(destination.x + (attempt % 2 === 0 ? 2 : -2), destination.y, { steps: 3 });
      }
    }
    await shown();
    await options.whileHeld?.();
    await page.mouse.up();
  } finally {
    if (options.alt) {
      await page.keyboard.up('Alt');
    }
  }
}

/** Presses on `source` and moves past the 5 px activation distance. @dnd-kit ignores a press that comes too soon after a drop. */
async function startDrag(page: Page, source: Locator) {
  await expect(async () => {
    const box = await source.boundingBox();
    if (!box) {
      throw new Error('The drag source has no box');
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.up();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 12, y + 12, { steps: 4 });
    await expect(page.locator('[data-dnd-dragging]')).toHaveCount(1, { timeout: 2000 });
  }).toPass();
}

/** A point on a locator: its horizontal centre and `fraction` of its height. */
export function centerOf(locator: Locator, fraction = 0.5) {
  return async () => {
    const box = await locator.boundingBox();
    if (!box) {
      throw new Error('The drop target has no box');
    }
    return { x: box.x + box.width / 2, y: box.y + box.height * fraction };
  };
}

/** A point on a locator at `fx` of its width and `fy` of its height. */
export function pointAt(locator: Locator, fx: number, fy = 0.5) {
  return async () => {
    const box = await locator.boundingBox();
    if (!box) {
      throw new Error('The drop target has no box');
    }
    return { x: box.x + box.width * fx, y: box.y + box.height * fy };
  };
}

/** The middle of the space between two neighbouring locators, side by side (`horizontal`) or stacked: the gap a move drops into. */
export function gapBetween(first: Locator, second: Locator, horizontal: boolean) {
  return async () => {
    const a = await first.boundingBox();
    const b = await second.boundingBox();
    if (!a || !b) {
      throw new Error('A locator beside the gap has no box');
    }
    return horizontal
      ? { x: (a.x + a.width + b.x) / 2, y: a.y + a.height / 2 }
      : { x: a.x + 40, y: (a.y + a.height + b.y) / 2 };
  };
}

/** The aria-labels ("Open <name>") of a day's chips, in order. */
export async function chipNames(day: Locator): Promise<(string | null)[]> {
  return day.getByTestId('template-session-chip').evaluateAll((chips) => chips.map((chip) => chip.getAttribute('aria-label')));
}

/** Creates a training template through the drawer and waits for its editor. */
export async function createTemplate(page: Page, name: string): Promise<void> {
  await page.goto('/training-templates');
  await page.getByRole('button', { name: 'New template' }).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).fill(name);
  await page.getByRole('radio', { name: 'Strength' }).click();
  await page.getByRole('button', { name: 'Create & open editor' }).click();
  await expect(page.getByTestId('library-session').nth(2)).toBeVisible({ timeout: EDITOR_LOAD_MS });
}

/** A session to start with: where it is and its name. Each gets one exercise. */
export interface SeedSession {
  week: number;
  day: number;
  name: string;
}

function buildWeeks(sessions: SeedSession[]) {
  return Array.from({ length: WEEK_COUNT }, (_, weekIndex) => ({
    weekNumber: weekIndex + 1,
    days: Array.from({ length: 7 }, (_, dayIndex) => ({
      dayOfWeek: dayIndex + 1,
      sessions: sessions
        .filter((session) => session.week === weekIndex + 1 && session.day === dayIndex + 1)
        .map((session, index) => ({
          name: session.name,
          order: index + 1,
          workouts: [],
          standaloneExercises: [
            { exerciseExternalId: randomUUID(), exerciseName: 'Squat', order: 1, sets: [{ setNumber: 1, reps: 5 }] },
          ],
        })),
    })),
  }));
}

/**
 * Creates a training template over the API, already holding `sessions`, and opens its editor. Building the start with
 * real drags cost more time than the drag under test and ran into the test timeout on a slow machine.
 */
export async function openTemplate(page: Page, baseURL: string | undefined, name: string, sessions: SeedSession[] = []): Promise<void> {
  const password = process.env['QA_SEED_PASSWORD'];
  if (!password) {
    throw new Error('[template-drag] QA_SEED_PASSWORD is not set. Copy .env.test.example to .env.test and fill it in.');
  }
  const api = await apiRequest.newContext({ baseURL });
  let templateId: string;
  try {
    const login = await api.post('/auth/login', { data: { email: TRAINER_EMAIL, password } });
    expect(login.status(), 'POST /auth/login').toBe(200);
    const { accessToken } = (await login.json()) as { accessToken: string };
    const created = await api.post('/training/plan-templates', {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name, goal: 'Strength', weeks: buildWeeks(sessions) },
    });
    expect(created.status(), await created.text()).toBe(201);
    ({ templateId } = (await created.json()) as { templateId: string });
  } finally {
    await api.dispose();
  }
  await page.goto(`/training-templates/${templateId}`);
  await expect(page.getByTestId('library-session').nth(2)).toBeVisible({ timeout: EDITOR_LOAD_MS });
}

/**
 * Records which day cells ("week:day") a session slides into from now on. A slide lasts 400 ms, so looking for a running
 * animation after the drop misses it on a slow machine.
 */
export async function recordSlides(page: Page): Promise<() => Promise<string[]>> {
  const slides = await page.evaluateHandle(() => {
    const cells: string[] = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const cell = this.matches('[data-chip-slot]') ? this.closest<HTMLElement>('[data-day-cell]')?.dataset.dayCell : undefined;
      if (cell) {
        cells.push(cell);
      }
      return animate.apply(this, args);
    };
    return cells;
  });
  return () => slides.evaluate((cells) => [...cells]);
}
