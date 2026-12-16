/**
 * Training template editor, Program view: sessions land at the slot under the pointer, and a chip reorders inside
 * its day. Real pointer moves, because @dnd-kit collision and the insertion line read the live geometry.
 *
 * One journey on the seeded trainer's session library (no workouts there): three library sessions on one day, the
 * third dropped over a chip, then the last chip dragged above the first.
 */
import type { Locator, Page } from '@playwright/test';
import { trainerTest as test, expect } from '../fixtures/auth';

const WEEK = 1;
const DAY = 3;

/**
 * Presses on `source`, moves to `point` in steps, waits until `day` shows the drop outline, runs `whileHeld`, then
 * releases. The wait matters: @dnd-kit updates its target a moment after the pointer, and the path from the library
 * crosses other days, so an immediate release can still hold one of those.
 */
async function dragTo(
  page: Page,
  source: Locator,
  day: Locator,
  point: () => Promise<{ x: number; y: number }>,
  whileHeld?: () => Promise<void>,
) {
  const box = await source.boundingBox();
  if (!box) {
    throw new Error('The drag source has no box');
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // Past the 5 px activation distance first, so the drag has started before it travels.
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 12, { steps: 4 });
  const target = await point();
  await page.mouse.move(target.x, target.y, { steps: 20 });
  // Under load @dnd-kit can miss the last moves: nudge the pointer a pixel to re-run its collision check.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await expect(day).toHaveClass(/outline-dashed/, { timeout: 1500 });
      break;
    } catch {
      await page.mouse.move(target.x + (attempt % 2 === 0 ? 2 : -2), target.y, { steps: 3 });
    }
  }
  await expect(day).toHaveClass(/outline-dashed/);
  await whileHeld?.();
  await page.mouse.up();
}

async function chipNames(day: Locator): Promise<(string | null)[]> {
  return day.getByTestId('template-session-chip').evaluateAll((chips) => chips.map((chip) => chip.getAttribute('aria-label')));
}

test('library sessions land under the pointer and a chip reorders inside its day', async ({ page }) => {
  await page.goto('/training-templates');
  await page.getByRole('button', { name: 'New template' }).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).fill('Drag order template');
  await page.getByRole('radio', { name: 'Strength' }).click();
  await page.getByRole('button', { name: 'Create & open editor' }).click();

  const day = page.getByTestId(`day-${WEEK}-${DAY}`);
  const tiles = page.getByTestId('library-session');
  await expect(tiles.nth(2)).toBeVisible();
  const handle = (index: number) => tiles.nth(index).locator('[aria-label^="Drag "]');
  const nameOf = async (index: number) => ((await handle(index).getAttribute('aria-label')) ?? '').replace(/^Drag (.*) onto a day$/, '$1');
  const names = [await nameOf(0), await nameOf(1), await nameOf(2)];
  const open = (name: string) => `Open ${name}`;

  const centerOf = (locator: Locator, fraction = 0.5) => async () => {
    const box = await locator.boundingBox();
    if (!box) {
      throw new Error('The drop target has no box');
    }
    return { x: box.x + box.width / 2, y: box.y + box.height * fraction };
  };

  // Two sessions onto the empty day: the second below the first.
  await dragTo(page, handle(0), day, centerOf(day));
  await expect(day.getByTestId('template-session-chip')).toHaveCount(1);
  await dragTo(page, handle(1), day, centerOf(day.getByTestId('template-session-chip').first(), 0.9));
  await expect(day.getByTestId('template-session-chip')).toHaveCount(2);
  expect(await chipNames(day)).toEqual([open(names[0] ?? ''), open(names[1] ?? '')]);

  // The third one is held over the lower half of the first chip: the day shows its dashed outline and the
  // insertion line although a chip is the drop target, and the session lands between the two.
  await dragTo(page, handle(2), day, centerOf(day.getByTestId('template-session-chip').first(), 0.8), async () => {
    await expect(day).toHaveClass(/outline-dashed/);
    await expect(day.getByTestId('drop-insertion-line')).toHaveCount(1);
  });
  await expect(day.getByTestId('template-session-chip')).toHaveCount(3);
  expect(await chipNames(day)).toEqual([open(names[0] ?? ''), open(names[2] ?? ''), open(names[1] ?? '')]);
  await expect(day.getByTestId('drop-insertion-line')).toHaveCount(0);

  // The last chip dragged to the top half of the first one goes first.
  const chips = day.getByTestId('template-session-chip');
  await dragTo(page, chips.nth(2), day, centerOf(chips.first(), 0.15));
  await expect.poll(() => chipNames(day)).toEqual([open(names[1] ?? ''), open(names[0] ?? ''), open(names[2] ?? '')]);
});
