/**
 * New template dialog: the "+ Custom" chip adds a named meal slot (a kind plus a name) that is sent with the
 * create request; blank and duplicate names are refused inline, and a custom chip removes itself on click.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { MealKind } from '@/api/generated';
import type { CreateNutritionPlanTemplateRequest } from '@/api/generated';
import NewPlanTemplateSheet from '@/components/plan-templates/NewPlanTemplateSheet';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const TEMPLATE_ID = '00000000-0000-0000-1245-000000000001';

function renderSheet(onOpenChange: (open: boolean) => void = () => undefined) {
  return renderWithProviders(<NewPlanTemplateSheet open onOpenChange={onOpenChange} />);
}

type User = ReturnType<typeof renderSheet>['user'];

async function openTab(user: User, name: 'Details' | 'Structure') {
  await user.click(screen.getByRole('tab', { name }));
}

async function addCustom(user: ReturnType<typeof renderSheet>['user'], name: string) {
  await user.click(screen.getByRole('button', { name: '+ Custom' }));
  await user.type(screen.getByRole('textbox', { name: 'Meal name' }), name);
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

describe('New plan template sheet: custom meals', () => {
  it('sends an added custom meal as {kind, name} and focuses the chip again', async () => {
    let body: CreateNutritionPlanTemplateRequest | undefined;
    server.use(
      http.post(apiUrl('/nutrition/plan-templates'), async ({ request }) => {
        body = (await request.json()) as CreateNutritionPlanTemplateRequest;
        return HttpResponse.json({ templateId: TEMPLATE_ID }, { status: 201 });
      }),
    );
    const { user } = renderSheet();

    await openTab(user, 'Structure');
    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    await user.type(screen.getByRole('textbox', { name: 'Meal name' }), '  Pre-bed shake ');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Time of day' }), MealKind.Dinner);
    await user.keyboard('{Enter}');

    const chip = screen.getByRole('button', { name: 'Pre-bed shake' });
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '+ Custom' })).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: 'Meal name' })).not.toBeInTheDocument();

    await openTab(user, 'Details');
    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Cut');
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: 'Create & open editor' }));

    await waitFor(() => expect(body).toBeDefined());
    const meals = body?.weeks?.[0]?.days?.[0]?.meals ?? [];
    expect(meals).toHaveLength(5);
    expect(meals.filter((meal) => meal.name === undefined).map((meal) => meal.kind)).toEqual([
      MealKind.Breakfast,
      MealKind.MorningSnack,
      MealKind.Lunch,
      MealKind.Dinner,
    ]);
    expect(meals.find((meal) => meal.name !== undefined)).toMatchObject({ kind: MealKind.Dinner, name: 'Pre-bed shake' });
  });

  it('refuses a blank name and a duplicate of the same kind, case-insensitively', async () => {
    const { user } = renderSheet();

    await openTab(user, 'Structure');
    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name for the meal.');

    await user.type(screen.getByRole('textbox', { name: 'Meal name' }), 'Shake');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('button', { name: 'Shake' })).toBeInTheDocument();

    await addCustom(user, 'shake');
    expect(await screen.findByRole('alert')).toHaveTextContent('already have a meal with this name');
    expect(screen.queryByRole('button', { name: 'shake' })).not.toBeInTheDocument();
  });

  it('disables unselected kind chips once the day holds the maximum number of meals', async () => {
    const { user } = renderSheet();
    await openTab(user, 'Structure');
    // Four kinds are on by default; 16 custom meals fill the day to 20.
    for (let i = 1; i <= 16; i++) await addCustom(user, `M${i}`);

    expect(screen.getByRole('button', { name: 'Afternoon snack' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Breakfast/ })).toBeEnabled();
  });

  it('removes a custom chip when it is clicked, and Escape closes only the input', async () => {
    const { user } = renderSheet();
    await openTab(user, 'Structure');
    await addCustom(user, 'Shake');

    await user.click(screen.getByRole('button', { name: 'Shake' }));
    expect(screen.queryByRole('button', { name: 'Shake' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Meal name' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Custom' })).toHaveFocus();
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'New template' })).toBeInTheDocument();
  });

  it('closes the sheet on Escape after the custom input was left open on another tab', async () => {
    const onOpenChange = vi.fn();
    const { user } = renderSheet(onOpenChange);
    await openTab(user, 'Structure');
    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    expect(screen.getByRole('textbox', { name: 'Meal name' })).toBeInTheDocument();

    await openTab(user, 'Details');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});

describe('New plan template sheet: tabs', () => {
  it('sends nothing for an invalid kcal submitted from Details and shows Structure', async () => {
    let posted = false;
    server.use(
      http.post(apiUrl('/nutrition/plan-templates'), () => {
        posted = true;
        return HttpResponse.json({ templateId: TEMPLATE_ID }, { status: 201 });
      }),
    );
    const { user } = renderSheet();

    await openTab(user, 'Structure');
    await user.type(screen.getByRole('textbox', { name: /^Daily calorie target/ }), '0');
    await openTab(user, 'Details');
    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Cut');
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: 'Create & open editor' }));

    expect(await screen.findByText('Enter a whole number of kcal between 1 and 20000.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Structure' })).toHaveAttribute('aria-selected', 'true');
    expect(posted).toBe(false);
  });
});
