import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import type { CreateFoodTagRequest, FoodTagDto } from '@/api/generated';
import FoodTagCreateDialog from '@/components/tags/FoodTagCreateDialog';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const CREATED: FoodTagDto = { tagId: 'f0000000-0000-4000-8000-000000000001', name: 'Low carb', colorHex: '#3B82F6' };

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

function renderDialog() {
  const onOpenChange = vi.fn();
  const onCreated = vi.fn();
  const view = renderWithProviders(<FoodTagCreateDialog open onOpenChange={onOpenChange} onCreated={onCreated} />, {
    auth: { roles: ['Nutritionist'] },
  });
  return { ...view, onOpenChange, onCreated };
}

async function submit(user: ReturnType<typeof renderDialog>['user'], name: string) {
  await user.type(screen.getByRole('textbox', { name: 'Name' }), name);
  await user.click(screen.getByRole('button', { name: 'Create tag' }));
}

describe('FoodTagCreateDialog', () => {
  it('shows colour, description and preview, creates the tag, reports it and closes', async () => {
    const bodies: CreateFoodTagRequest[] = [];
    server.use(
      http.post(apiUrl('/trainer/food-tags'), async ({ request }) => {
        bodies.push((await request.json()) as CreateFoodTagRequest);
        return HttpResponse.json(CREATED, { status: 201 });
      }),
      http.get(apiUrl('/trainer/food-tags'), () => HttpResponse.json({ tags: [CREATED] })),
    );
    const { user, onCreated, onOpenChange } = renderDialog();
    expect(screen.getByRole('textbox', { name: 'Description' })).toBeInTheDocument();
    expect(screen.getByText('Preview')).toBeInTheDocument();

    await submit(user, 'Low carb');

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(CREATED));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(bodies).toEqual([{ name: 'Low carb', colorHex: '#3B82F6' }]);
  });

  it('stays open on a duplicate name, shows the toast and reports nothing', async () => {
    server.use(http.post(apiUrl('/trainer/food-tags'), () => problem(409, 'FOOD_TAG_NAME_ALREADY_EXISTS')));
    const { user, onCreated, onOpenChange } = renderDialog();

    await submit(user, 'Low carb');

    await waitFor(() => expect(useToastStore.getState().toasts.length).toBeGreaterThan(0));
    expect(onCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
  });
});
