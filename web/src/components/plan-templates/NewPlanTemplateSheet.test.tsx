/**
 * New template dialog: the "+ Custom" chip adds a named meal slot (a kind plus a name) that is sent with the
 * create request; blank and duplicate names are refused inline, and a custom chip removes itself on click.
 */
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { MealKind } from '@/api/generated';
import type { CreateNutritionPlanTemplateRequest } from '@/api/generated';
import NewPlanTemplateSheet from '@/components/plan-templates/NewPlanTemplateSheet';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const TEMPLATE_ID = '00000000-0000-0000-1245-000000000001';

function renderSheet() {
  return renderWithProviders(<NewPlanTemplateSheet open onOpenChange={() => undefined} />);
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

    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    await user.type(screen.getByRole('textbox', { name: 'Meal name' }), '  Pre-bed shake ');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Time of day' }), MealKind.Dinner);
    await user.keyboard('{Enter}');

    const chip = screen.getByRole('button', { name: 'Pre-bed shake' });
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '+ Custom' })).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: 'Meal name' })).not.toBeInTheDocument();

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
    // Four kinds are on by default; 16 custom meals fill the day to 20.
    for (let i = 1; i <= 16; i++) await addCustom(user, `M${i}`);

    expect(screen.getByRole('button', { name: 'Afternoon snack' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Breakfast/ })).toBeEnabled();
  });

  it('removes a custom chip when it is clicked, and Escape closes only the input', async () => {
    const { user } = renderSheet();
    await addCustom(user, 'Shake');

    await user.click(screen.getByRole('button', { name: 'Shake' }));
    expect(screen.queryByRole('button', { name: 'Shake' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Custom' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Meal name' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Custom' })).toHaveFocus();
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'New template' })).toBeInTheDocument();
  });
});
