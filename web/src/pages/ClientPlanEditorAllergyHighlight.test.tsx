/**
 * The allergy banner's "Show them" in the client plan editor (#2428): jumps to the first meal with the allergen,
 * marks every such tile, steps through them (wrapping, across weeks), clears on Escape / Hide with focus back on
 * "Show them", and follows the document when a meal stops containing the allergen.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Allergen, MealKind } from '@/api/generated';
import {
  newPlanEditorState,
  pinEditorNow,
  servePlanEditor,
  PLAN_NAME,
  type PlanEditorState,
} from '@/test/clientPlanEditor';
import { renderPlanEditor } from '@/test/renderPlanEditor';

beforeEach(pinEditorNow);
afterEach(() => {
  vi.useRealTimers();
});

/** Milk in three meals (Tue lunch and Thu dinner of week 1, Mon breakfast of week 2), eggs in one (Wed snack). */
function allergyState(over: Partial<PlanEditorState> = {}): PlanEditorState {
  return newPlanEditorState({
    weekCount: 2,
    clientAllergens: [Allergen.Milk, Allergen.Eggs],
    foodAllergens: { yogurt: [Allergen.Milk], cheese: [Allergen.Milk], omelette: [Allergen.Eggs] },
    extraMeals: [
      { weekNumber: 1, dayOfWeek: 2, mealId: 'm-tue', kind: MealKind.Lunch, foodExternalId: 'yogurt' },
      { weekNumber: 1, dayOfWeek: 3, mealId: 'm-wed', kind: MealKind.AfternoonSnack, foodExternalId: 'omelette' },
      { weekNumber: 1, dayOfWeek: 4, mealId: 'm-thu', kind: MealKind.Dinner, foodExternalId: 'cheese' },
      { weekNumber: 2, dayOfWeek: 1, mealId: 'm-next', kind: MealKind.Breakfast, foodExternalId: 'yogurt' },
    ],
    ...over,
  });
}

/** Mounts the editor, opens the Plan info tab and waits for the banner. */
async function openBanner(state: PlanEditorState) {
  servePlanEditor(state);
  const view = renderPlanEditor();
  await screen.findByRole('heading', { name: PLAN_NAME });
  await screen.findAllByTestId('meal-cell');
  await view.user.click(await screen.findByRole('tab', { name: /Plan info/ }));
  const banner = await screen.findByTestId('allergen-banner');
  return { ...view, banner };
}

const tile = (mealId: string) => document.querySelector<HTMLElement>(`[data-testid="meal-cell"][data-meal-id="${mealId}"]`);
const marked = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-testid="meal-cell"][data-highlight]')).map(
    (element) => `${element.dataset['mealId']}:${element.dataset['highlight']}`,
  );
const showButtons = () => screen.getAllByRole('button', { name: 'Show them' });
const weekTabSelected = (week: number) =>
  expect(screen.getByRole('tab', { name: new RegExp(`Week ${week}`) })).toHaveAttribute('aria-selected', 'true');

describe('allergy banner "Show them"', () => {
  it('jumps to the first match, marks every matching tile of the week and announces the first step', async () => {
    const { user, banner } = await openBanner(allergyState());

    await user.click(showButtons()[0]);

    weekTabSelected(1);
    expect(marked().sort()).toEqual(['m-thu:marked', 'm-tue:active']);
    expect(tile('m-tue')).toHaveAccessibleDescription('Contains milk');
    expect(within(tile('m-tue')!).getByTestId('meal-highlight-badge')).toHaveAttribute('aria-hidden', 'true');
    // The eggs meal and the Monday breakfast carry nothing.
    expect(tile('m-wed')).not.toHaveAttribute('data-highlight');
    expect(within(banner).getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByTestId('allergen-live')).toHaveTextContent(/^Meal 1 of 3: Tuesday, .+, week 1$/);
    expect(banner).not.toHaveAttribute('role');
    // Focus left "Show them" before it unmounted: it is on Next.
    expect(screen.getByRole('button', { name: 'Next meal with milk' })).toHaveFocus();
  });

  it('opens the week of the first match when it is not the current one', async () => {
    const { user } = await openBanner(
      allergyState({ extraMeals: [{ weekNumber: 2, dayOfWeek: 1, mealId: 'm-next', kind: MealKind.Breakfast, foodExternalId: 'yogurt' }] }),
    );
    weekTabSelected(1);

    await user.click(showButtons()[0]);

    weekTabSelected(2);
    expect(marked()).toEqual(['m-next:active']);
    // One match: no Previous / Next, and focus is on Hide.
    expect(screen.queryByRole('button', { name: /^(Previous|Next) meal/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide meals with milk' })).toHaveFocus();
  });

  it('steps with Next and Previous, wraps at both ends and changes week', async () => {
    const { user, banner } = await openBanner(allergyState());
    await user.click(showButtons()[0]);

    await user.click(screen.getByRole('button', { name: 'Next meal with milk' }));
    expect(within(banner).getByText('2 of 3')).toBeInTheDocument();
    expect(tile('m-thu')).toHaveAttribute('data-highlight', 'active');
    expect(tile('m-tue')).toHaveAttribute('data-highlight', 'marked');

    await user.click(screen.getByRole('button', { name: 'Next meal with milk' }));
    expect(within(banner).getByText('3 of 3')).toBeInTheDocument();
    weekTabSelected(2);
    expect(marked()).toEqual(['m-next:active']);
    expect(screen.getByTestId('allergen-live')).toHaveTextContent(/^Meal 3 of 3: Monday, .+, week 2$/);

    await user.click(screen.getByRole('button', { name: 'Next meal with milk' }));
    expect(within(banner).getByText('1 of 3')).toBeInTheDocument();
    weekTabSelected(1);
    expect(tile('m-tue')).toHaveAttribute('data-highlight', 'active');

    await user.click(screen.getByRole('button', { name: 'Previous meal with milk' }));
    expect(within(banner).getByText('3 of 3')).toBeInTheDocument();
    weekTabSelected(2);
  });

  it('shows one allergen at a time', async () => {
    const { user } = await openBanner(allergyState());
    await user.click(showButtons()[0]);
    expect(tile('m-tue')).toHaveAttribute('data-highlight');

    // Milk now has the stepper, so the remaining "Show them" belongs to eggs.
    await user.click(showButtons()[0]);

    expect(screen.getByRole('button', { name: 'Show them' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next meal with milk' })).not.toBeInTheDocument();
    expect(marked()).toEqual(['m-wed:active']);
    expect(tile('m-wed')).toHaveAccessibleDescription('Contains eggs');
  });

  it('Escape in the stepper clears the marks and returns focus to that line\'s "Show them"', async () => {
    const { user } = await openBanner(allergyState());
    await user.click(showButtons()[0]);
    expect(screen.getByRole('button', { name: 'Next meal with milk' })).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(marked()).toEqual([]);
    expect(screen.queryByTestId('allergen-stepper')).not.toBeInTheDocument();
    expect(showButtons()[0]).toHaveFocus();
    expect(screen.getByTestId('allergen-live')).toBeEmptyDOMElement();
  });

  it('Hide clears the marks and returns focus to "Show them"', async () => {
    const { user } = await openBanner(allergyState());
    await user.click(showButtons()[1]);
    expect(screen.getByRole('button', { name: 'Hide meals with eggs' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Hide meals with eggs' }));

    expect(marked()).toEqual([]);
    expect(showButtons()).toHaveLength(2);
    expect(showButtons()[1]).toHaveFocus();
  });

  it('follows the document: a meal that loses the allergen drops out of the list', async () => {
    const { user } = await openBanner(allergyState());
    await user.click(showButtons()[0]);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();

    await user.click(tile('m-thu')!);
    await user.click(await screen.findByRole('button', { name: /Remove cheese/i }));

    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    expect(tile('m-thu')?.getAttribute('data-highlight') ?? null).toBeNull();
    expect(tile('m-tue')).toHaveAttribute('data-highlight', 'active');

    // Removing every match ends the highlight for good: bringing one back (undo) must not re-mark it by itself.
    await user.click(tile('m-tue')!);
    await user.click(await screen.findByRole('button', { name: /Remove yogurt/i }));
    await user.click(await screen.findByRole('tab', { name: /Week 2/ }));
    await user.click(tile('m-next')!);
    await user.click(await screen.findByRole('button', { name: /Remove yogurt/i }));
    expect(marked()).toEqual([]);

    await user.keyboard('{Control>}z{/Control}');

    expect(tile('m-next')).toBeInTheDocument();
    expect(marked()).toEqual([]);
    expect(screen.queryByTestId('allergen-stepper')).not.toBeInTheDocument();
    expect(showButtons()[0]).toBeInTheDocument();
  });

  it('works on a read-only plan', async () => {
    const { user } = await openBanner(allergyState({ status: 'Completed' }));

    await user.click(showButtons()[0]);

    expect(tile('m-tue')).toHaveAttribute('data-highlight', 'active');
    expect(screen.getByRole('button', { name: 'Next meal with milk' })).toHaveFocus();
  });
});
