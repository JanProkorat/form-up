/**
 * Training template editor, Program view: sessions land at the slot under the pointer, and a chip reorders inside
 * its day. Real pointer moves, because @dnd-kit collision and the insertion line read the live geometry.
 *
 * One journey on the seeded trainer's session library (no workouts there): three library sessions on one day, the
 * third dropped over a chip, then the last chip dragged above the first.
 */
import { trainerTest as test, expect } from '../fixtures/auth';
import { centerOf, chipNames, createTemplate, dragTo, openTemplate } from '../fixtures/template-drag';

const WEEK = 1;
const DAY = 3;

test('library sessions land under the pointer and a chip reorders inside its day', async ({ page }) => {
  // The one journey through the real New template drawer, with four drags after it.
  test.slow();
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

test.describe('with the session popover open', () => {
  // Room for a visible day beside the popover.
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('an exercise joins the session when dropped on the popover, and lands on the day when flicked past it', async ({ page, baseURL }) => {
    await openTemplate(page, baseURL, 'Popover drop template', [{ week: 1, day: 1, name: 'Session A' }]);
    const monday = page.getByTestId('day-1-1');
    const sunday = page.getByTestId('day-1-7');
    const chip = monday.getByTestId('template-session-chip');
    await expect(chip).toContainText('1 block');
    await chip.click();
    await page.getByRole('button', { name: 'Exercises', exact: true }).or(page.getByRole('tab', { name: 'Exercises', exact: true })).click();
    const exercise = page.getByTestId('library-exercise').first();
    const zone = page.getByTestId('popover-drop');
    await dragTo(page, exercise, zone, centerOf(zone), { line: page.locator('[data-testid="popover-drop"].border-training') });
    await expect(chip).toContainText('2 blocks');

    // A slow page and a quick hand: the last target @dnd-kit rendered is still a block of the popover at the release.
    const cdp = await page.context().newCDPSession(page);
    const block = await centerOf(page.locator('[data-session-popover] ol > li').first())();
    const day = await centerOf(sunday)();
    await dragTo(page, exercise, zone, centerOf(zone), {
      line: page.locator('[data-testid="popover-drop"].border-training'),
      whileHeld: async () => {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        await page.evaluate(
          async ([overBlock, overDay]) => {
            const send = (type: string, point: { x: number; y: number }) =>
              document.body.dispatchEvent(
                new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: point.x, clientY: point.y }),
              );
            const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
            send('pointermove', overBlock);
            await frame();
            send('pointermove', overDay);
            await frame();
            await frame();
            send('pointerup', overDay);
          },
          [block, day] as const,
        );
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      },
    });
    await expect(sunday.getByTestId('template-session-chip')).toContainText('1 block');
    await expect(chip).toContainText('2 blocks');
  });
});
