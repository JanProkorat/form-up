import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { FoodTagDto } from '@/api/generated';
import LibraryTagPickerPopover from '@/components/library/LibraryTagPickerPopover';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const KETO: FoodTagDto = { tagId: 'f0000000-0000-4000-8000-000000000001', name: 'Keto', colorHex: '#10b981' };
const VEGAN: FoodTagDto = { tagId: 'f0000000-0000-4000-8000-000000000002', name: 'Vegan', colorHex: '#3b82f6' };
const NEW_TAG: FoodTagDto = { tagId: 'f0000000-0000-4000-8000-000000000003', name: 'Post workout', colorHex: '#3B82F6' };

function renderPicker(isReplacing = false) {
  const onReplace = vi.fn();
  server.use(
    http.get(apiUrl('/trainer/food-tags'), () => HttpResponse.json({ tags: [KETO, VEGAN] })),
    http.post(apiUrl('/trainer/food-tags'), () => HttpResponse.json(NEW_TAG, { status: 201 })),
  );
  const view = renderWithProviders(
    <LibraryTagPickerPopover assignedTags={[KETO]} isReplacing={isReplacing} onReplace={onReplace} />,
    { auth: { roles: ['Nutritionist'] } },
  );
  return { ...view, onReplace };
}

describe('LibraryTagPickerPopover', () => {
  it('shows the assigned tags in the trigger and replaces the full set when one is ticked', async () => {
    const { user, onReplace } = renderPicker();
    const trigger = screen.getByRole('button', { name: 'Assign tags' });
    expect(await within(trigger).findByText('Keto')).toBeInTheDocument();

    await user.click(trigger);
    await user.click(await screen.findByRole('checkbox', { name: 'Vegan' }));

    expect(onReplace).toHaveBeenCalledWith([KETO.tagId, VEGAN.tagId]);
  });

  it('locks the checkboxes while the replace call is in flight', async () => {
    const { user } = renderPicker(true);
    await user.click(screen.getByRole('button', { name: 'Assign tags' }));
    expect(await screen.findByRole('checkbox', { name: 'Keto' })).toBeDisabled();
  });

  it('creates a tag from the full dialog and assigns it together with the current ones', async () => {
    const { user, onReplace } = renderPicker();
    await user.click(screen.getByRole('button', { name: 'Assign tags' }));
    await user.click(await screen.findByRole('button', { name: 'Create tag' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create a new tag' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Post workout');
    await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));

    await waitFor(() => expect(onReplace).toHaveBeenCalledWith([KETO.tagId, NEW_TAG.tagId]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
