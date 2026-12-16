/**
 * Training template editor, Program view: sessions land at the slot under the pointer, and a chip reorders inside
 * its day. Real pointer moves, because @dnd-kit collision and the insertion line read the live geometry.
 *
 * One journey on the seeded trainer's session library (no workouts there): three library sessions on one day, the
 * third dropped over a chip, then the last chip dragged above the first.
 */
import { trainerTest as test, expect } from '../fixtures/auth';
import { centerOf, chipNames, createTemplate, dragTo } from '../fixtures/template-drag';

const WEEK = 1;
const DAY = 3;

test('library sessions land under the pointer and a chip reorders inside its day', async ({ page }) => {
  await createTemplate(page, 'Drag order template');

  const day = page.getByTestId(`day-${WEEK}-${DAY}`);
  const tiles = page.getByTestId('library-session');
  const handle = (index: number) => tiles.nth(index).locator('[aria-label^="Drag "]');
  const nameOf = async (index: number) => ((await handle(index).getAttribute('aria-label')) ?? '').replace(/^Drag (.*) onto a day$/, '$1');
  const names = [await nameOf(0), await nameOf(1), await nameOf(2)];
  const open = (name: string) => `Open ${name}`;

  // Two sessions onto the empty day: the second below the first.
  await dragTo(page, handle(0), day, centerOf(day));
  await expect(day.getByTestId('template-session-chip')).toHaveCount(1);
  await dragTo(page, handle(1), day, centerOf(day.getByTestId('template-session-chip').first(), 0.9));
  await expect(day.getByTestId('template-session-chip')).toHaveCount(2);
  expect(await chipNames(day)).toEqual([open(names[0] ?? ''), open(names[1] ?? '')]);

  // The third one is held over the lower half of the first chip: the day shows its dashed outline and the
  // insertion line although a chip is the drop target, and the session lands between the two.
  await dragTo(page, handle(2), day, centerOf(day.getByTestId('template-session-chip').first(), 0.8), {
    whileHeld: async () => {
      await expect(day.getByTestId('drop-insertion-line')).toHaveCount(1);
    },
  });
  await expect(day.getByTestId('template-session-chip')).toHaveCount(3);
  expect(await chipNames(day)).toEqual([open(names[0] ?? ''), open(names[2] ?? ''), open(names[1] ?? '')]);
  await expect(day.getByTestId('drop-insertion-line')).toHaveCount(0);

  // The last chip dragged to the top half of the first one goes first.
  const chips = day.getByTestId('template-session-chip');
  await dragTo(page, chips.nth(2), day, centerOf(chips.first(), 0.15));
  await expect.poll(() => chipNames(day)).toEqual([open(names[1] ?? ''), open(names[0] ?? ''), open(names[2] ?? '')]);
});
