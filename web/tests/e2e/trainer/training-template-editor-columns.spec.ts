/**
 * Training template editor, Program view: a weekday header drags a whole column (every week), a week row copies with
 * Alt. Plain drop moves, Alt-drop copies, and a copy onto filled sessions asks Replace or Append.
 *
 * Each test builds the same start: Monday of week 1 holds sessions A and B, Friday holds C (library sessions of the
 * seeded trainer). Real pointer moves with Alt held through `page.keyboard`.
 */
import type { Page } from '@playwright/test';
import { trainerTest as test, expect } from '../fixtures/auth';
import { centerOf, chipNames, createTemplate, dragTo } from '../fixtures/template-drag';

async function seed(page: Page, name: string) {
  await createTemplate(page, name);
  const tiles = page.getByTestId('library-session');
  const handle = (index: number) => tiles.nth(index).locator('[aria-label^="Drag "]');
  const nameOf = async (index: number) => ((await handle(index).getAttribute('aria-label')) ?? '').replace(/^Drag (.*) onto a day$/, '$1');
  const names = [await nameOf(0), await nameOf(1), await nameOf(2)];
  const monday = page.getByTestId('day-1-1');
  const friday = page.getByTestId('day-1-5');
  await dragTo(page, handle(0), monday, centerOf(monday));
  await expect(monday.getByTestId('template-session-chip')).toHaveCount(1);
  await dragTo(page, handle(1), monday, centerOf(monday.getByTestId('template-session-chip').first(), 0.9));
  await expect(monday.getByTestId('template-session-chip')).toHaveCount(2);
  await dragTo(page, handle(2), friday, centerOf(friday));
  await expect(friday.getByTestId('template-session-chip')).toHaveCount(1);
  const open = names.map((item) => `Open ${item}`);
  return { handle, open, monday, friday };
}

const header = (page: Page, day: number) => page.getByTestId(`day-header-${day}`);
const grip = (page: Page, day: number) => header(page, day).getByRole('button');

test('a plain header drop moves the weekday in every week and the ones between shift', async ({ page }) => {
  const { open, monday, friday } = await seed(page, 'Column move template');

  await dragTo(page, grip(page, 1), header(page, 3), centerOf(header(page, 3)), {
    whileHeld: async () => {
      // The target weekday lights up in every week, not only the header.
      await expect(page.getByTestId('day-1-3')).toHaveClass(/outline-dashed/);
      await expect(page.getByTestId('day-8-3')).toHaveClass(/outline-dashed/);
    },
  });

  await expect.poll(() => chipNames(page.getByTestId('day-1-3'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([]);
  expect(await chipNames(friday)).toEqual([open[2]]);
});

test('an Alt header drop onto an empty weekday copies it at once, without a dialog', async ({ page }) => {
  const { open, monday } = await seed(page, 'Column copy template');

  await dragTo(page, grip(page, 1), header(page, 3), centerOf(header(page, 3)), { alt: true });

  await expect.poll(() => chipNames(page.getByTestId('day-1-3'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
  await expect(page.getByTestId('template-copy-dialog')).toHaveCount(0);
});

test('an Alt header drop onto a filled weekday asks, and Append puts the copies after its sessions', async ({ page }) => {
  const { open, monday, friday } = await seed(page, 'Column append template');

  await dragTo(page, grip(page, 1), header(page, 5), centerOf(header(page, 5)), { alt: true });

  const dialog = page.getByTestId('template-copy-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Append' }).click();
  await expect(dialog).toHaveCount(0);

  await expect.poll(() => chipNames(friday)).toEqual([open[2], open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
});

test('an Alt week drop onto a filled week asks, and Replace makes it a copy of the source', async ({ page }) => {
  const { open, handle, monday, friday } = await seed(page, 'Week copy template');
  // Week 2 gets a session on Tuesday that the copy must replace.
  const tuesdayTwo = page.getByTestId('day-2-2');
  await dragTo(page, handle(2), tuesdayTwo, centerOf(tuesdayTwo));
  await expect(tuesdayTwo.getByTestId('template-session-chip')).toHaveCount(1);

  const weekTwo = page.getByTestId('week-2');
  await dragTo(page, page.getByLabel('Drag to reorder week 1'), weekTwo, async () => {
    const box = await weekTwo.boundingBox();
    if (!box) {
      throw new Error('Week 2 has no box');
    }
    return { x: box.x + 40, y: box.y + box.height / 2 };
  }, { alt: true });

  const dialog = page.getByTestId('template-copy-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(dialog).toHaveCount(0);

  await expect.poll(() => chipNames(page.getByTestId('day-2-1'))).toEqual([open[0], open[1]]);
  expect(await chipNames(page.getByTestId('day-2-5'))).toEqual([open[2]]);
  expect(await chipNames(tuesdayTwo)).toEqual([]);
  // The source week is untouched.
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
  expect(await chipNames(friday)).toEqual([open[2]]);
});
