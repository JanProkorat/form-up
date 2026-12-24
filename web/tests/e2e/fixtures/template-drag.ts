/** Helpers for the training template editor's drag specs: real pointer moves, a new template, chip names. */
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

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
  await expect(page.getByTestId('library-session').nth(2)).toBeVisible();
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
