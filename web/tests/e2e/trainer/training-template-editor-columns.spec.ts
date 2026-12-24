/**
 * Training template editor, Program view: a weekday header drags a whole column (every week), a week handle drags a
 * week row. Dropped onto another weekday or week it copies (a copy onto filled sessions asks Replace or Append); dropped
 * in the gap between two it moves, and an insertion line shows where. No modifier key is involved.
 *
 * Each test starts the same: Monday of week 1 holds sessions A and B, Friday holds C. Real pointer moves.
 */
import type { Page } from '@playwright/test';
import { trainerTest as test, expect } from '../fixtures/auth';
import { centerOf, chipNames, dragTo, gapBetween, openTemplate, pointAt, recordSlides, type SeedSession } from '../fixtures/template-drag';

// The whole grid fits: near the edge of a scrollable grid a held drag scrolls it, and another day slides under the pointer.
test.use({ viewport: { width: 1920, height: 1080 } });

/** How far @dnd-kit moves a keyboard drag per arrow press. */
const KEY_STEP_PX = 10;

async function seed(page: Page, baseURL: string | undefined, name: string, extra: SeedSession[] = []) {
  const names = ['Session A', 'Session B', 'Session C'] as const;
  await openTemplate(page, baseURL, name, [
    { week: 1, day: 1, name: names[0] },
    { week: 1, day: 1, name: names[1] },
    { week: 1, day: 5, name: names[2] },
    ...extra,
  ]);
  const monday = page.getByTestId('day-1-1');
  const friday = page.getByTestId('day-1-5');
  const open = names.map((item) => `Open ${item}`);
  await expect.poll(() => chipNames(monday)).toEqual([open[0], open[1]]);
  await expect.poll(() => chipNames(friday)).toEqual([open[2]]);
  return { open, monday, friday };
}

const header = (page: Page, day: number) => page.getByTestId(`day-header-${day}`);
// The header's drag handle, not its note button.
const grip = (page: Page, day: number) => header(page, day).getByRole('button', { name: /column: drag/ });
const weekGrip = (page: Page, week: number) => page.getByLabel(new RegExp(`^Week ${week}: drag`));

test('a header dropped between two weekdays moves it, the line shows and no weekday is filled', async ({ page, baseURL }) => {
  const { open, monday, friday } = await seed(page, baseURL, 'Column move template');
  const slides = await recordSlides(page);

  // The gap between Wednesday and Thursday: Monday lands on Wednesday and the ones in between shift left.
  await dragTo(page, grip(page, 1), header(page, 4), gapBetween(header(page, 3), header(page, 4), true), {
    line: page.getByTestId('move-line-column'),
    whileHeld: async () => {
      await expect(page.getByTestId('day-1-3')).not.toHaveAttribute('data-drop-hint');
      await expect(page.getByTestId('day-1-4')).not.toHaveAttribute('data-drop-hint');
      await expect(header(page, 4)).not.toHaveAttribute('data-drop-hint');
    },
  });

  // The moved sessions slide from Monday to Wednesday instead of jumping there.
  await expect.poll(slides).toContain('1:3');
  await expect.poll(() => chipNames(page.getByTestId('day-1-3'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([]);
  expect(await chipNames(friday)).toEqual([open[2]]);
  await expect(page.getByTestId('move-line-column')).toHaveCount(0);
});

test('a header dropped on the left quarter of the first weekday moves it to position 1', async ({ page, baseURL }) => {
  const { open, monday, friday } = await seed(page, baseURL, 'Column move first template');

  await dragTo(page, grip(page, 5), header(page, 1), pointAt(header(page, 1), 0.1), {
    line: page.getByTestId('move-line-column'),
    whileHeld: async () => {
      await expect(page.getByTestId('day-1-1')).not.toHaveAttribute('data-drop-hint');
    },
  });

  // Friday lands on Monday and the weekdays before it shift one to the right.
  await expect.poll(() => chipNames(monday)).toEqual([open[2]]);
  expect(await chipNames(page.getByTestId('day-1-2'))).toEqual([open[0], open[1]]);
  expect(await chipNames(friday)).toEqual([]);
});

test('a header dropped onto an empty weekday copies it at once, in every week, without a dialog', async ({ page, baseURL }) => {
  const { open, monday } = await seed(page, baseURL, 'Column copy template');

  await dragTo(page, grip(page, 1), header(page, 3), centerOf(header(page, 3)), {
    whileHeld: async () => {
      // The whole target column lights up, header and the day in every week, and no line shows.
      await expect(page.getByTestId('day-1-3')).toHaveAttribute('data-drop-hint', '');
      await expect(page.getByTestId('day-8-3')).toHaveAttribute('data-drop-hint', '');
      await expect(page.getByTestId('move-line-column')).toHaveCount(0);
    },
  });

  await expect.poll(() => chipNames(page.getByTestId('day-1-3'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
  await expect(page.getByTestId('template-copy-dialog')).toHaveCount(0);
});

test('a header dropped onto a filled weekday asks, and Append puts the copies after its sessions', async ({ page, baseURL }) => {
  const { open, monday, friday } = await seed(page, baseURL, 'Column append template');

  await dragTo(page, grip(page, 1), header(page, 5), centerOf(header(page, 5)));

  const dialog = page.getByTestId('template-copy-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Append' }).click();
  await expect(dialog).toHaveCount(0);

  await expect.poll(() => chipNames(friday)).toEqual([open[2], open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
});

test('a week dropped onto a filled week asks, and Replace makes it a copy of the source', async ({ page, baseURL }) => {
  // Week 2 has a session on Tuesday that the copy must replace.
  const { open, monday, friday } = await seed(page, baseURL, 'Week copy template', [{ week: 2, day: 2, name: 'Session D' }]);
  const tuesdayTwo = page.getByTestId('day-2-2');
  await expect(tuesdayTwo.getByTestId('template-session-chip')).toHaveCount(1);

  const weekTwo = page.getByTestId('week-2');
  await dragTo(page, weekGrip(page, 1), weekTwo, async () => {
    const box = await weekTwo.boundingBox();
    if (!box) {
      throw new Error('Week 2 has no box');
    }
    return { x: box.x + 40, y: box.y + box.height / 2 };
  }, {
    whileHeld: async () => {
      await expect(page.getByTestId('move-line-week')).toHaveCount(0);
    },
  });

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

test('a week dropped onto an empty week copies it at once, without a dialog', async ({ page, baseURL }) => {
  const { open, monday } = await seed(page, baseURL, 'Week copy empty template');

  const weekThree = page.getByTestId('week-3');
  await dragTo(page, weekGrip(page, 1), weekThree, centerOf(weekThree));

  await expect.poll(() => chipNames(page.getByTestId('day-3-1'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([open[0], open[1]]);
  await expect(page.getByTestId('template-copy-dialog')).toHaveCount(0);
});

test('a week dropped between two weeks moves it, the line shows and no week is filled', async ({ page, baseURL }) => {
  const { open, monday, friday } = await seed(page, baseURL, 'Week move template');
  const slides = await recordSlides(page);

  // The dragged row itself, not the placeholder copy the drag library leaves in its old place.
  const weekOneLeft = () =>
    page.evaluate(() => document.querySelector('[data-week-row="1"]:not([data-dnd-placeholder])')?.getBoundingClientRect().left ?? null);
  const startLeft = await weekOneLeft();

  // The gap between weeks 2 and 3: week 1 becomes week 2 and week 2 becomes week 1.
  await dragTo(page, weekGrip(page, 1), page.getByTestId('week-3'), gapBetween(page.getByTestId('week-2'), page.getByTestId('week-3'), false), {
    line: page.getByTestId('move-line-week'),
    whileHeld: async () => {
      await expect(page.getByTestId('week-2')).not.toHaveAttribute('data-drop-hint');
      await expect(page.getByTestId('week-3')).not.toHaveAttribute('data-drop-hint');
      // The pointer moved sideways on its way, but the row only moves up and down.
      expect(await weekOneLeft()).toBe(startLeft);
    },
  });

  // The moved sessions slide from week 1 down to week 2 instead of jumping there.
  await expect.poll(slides).toContain('2:1');
  await expect.poll(() => chipNames(page.getByTestId('day-2-1'))).toEqual([open[0], open[1]]);
  expect(await chipNames(page.getByTestId('day-2-5'))).toEqual([open[2]]);
  expect(await chipNames(monday)).toEqual([]);
  expect(await chipNames(friday)).toEqual([]);
  await expect(page.getByTestId('move-line-week')).toHaveCount(0);
});

test('a header dragged with the keyboard shows the line in a gap and moves there on drop', async ({ page, baseURL }) => {
  const { open, monday } = await seed(page, baseURL, 'Column keyboard template');

  // Space picks Monday up; arrows carry it right past Tuesday's middle into the Tuesday-Wednesday gap.
  await grip(page, 1).focus();
  await page.keyboard.press('Space');
  const line = page.getByTestId('move-line-column');
  const start = await centerOf(page.locator('[data-dnd-dragging]'))();
  const gap = await gapBetween(header(page, 2), header(page, 3), true)();
  // Counted, not pressed until the line shows: on a slow machine it shows late and the loop overshoots the gap.
  const presses = Math.round((gap.x - start.x) / KEY_STEP_PX);
  for (let press = 0; press < presses; press += 1) {
    await page.keyboard.press('ArrowRight');
  }
  await expect(line).toBeVisible();
  await expect(page.getByTestId('day-1-3')).not.toHaveAttribute('data-drop-hint');
  await page.keyboard.press('Space');

  // Monday lands after Tuesday, and Tuesday shifts onto Monday.
  await expect.poll(() => chipNames(page.getByTestId('day-1-2'))).toEqual([open[0], open[1]]);
  expect(await chipNames(monday)).toEqual([]);
  await expect(line).toHaveCount(0);
  await expect(page.getByTestId('template-copy-dialog')).toHaveCount(0);
});
