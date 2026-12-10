import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import TagMultiSelect from '@/components/tags/TagMultiSelect';
import { renderWithProviders } from '@/test/render';

const PLACEHOLDER = 'Select tags';
const TAGS = [
  { id: 't-1', name: 'Rehab', colorHex: '#ef4444' },
  { id: 't-2', name: 'Mobility', colorHex: '#3b82f6' },
];

function renderSelect(overrides: Partial<ComponentProps<typeof TagMultiSelect>> = {}) {
  const onChange = vi.fn();
  const onCreateClick = vi.fn();
  const view = renderWithProviders(
    <TagMultiSelect
      tags={TAGS}
      selectedIds={['t-1']}
      onChange={onChange}
      onCreateClick={onCreateClick}
      variant="neutral"
      triggerLabel="My tags"
      placeholder={PLACEHOLDER}
      emptyLabel="No tags yet."
      createLabel="Create tag"
      {...overrides}
    />,
  );
  return { ...view, onChange, onCreateClick };
}

describe('TagMultiSelect', () => {
  it('shows the selected tags as chips in the trigger and the placeholder when none are selected', () => {
    const { unmount } = renderSelect();
    expect(within(screen.getByRole('button', { name: 'My tags' })).getByText('Rehab')).toBeInTheDocument();
    expect(screen.queryByText('Mobility')).not.toBeInTheDocument();
    unmount();

    renderSelect({ selectedIds: [] });
    expect(within(screen.getByRole('button', { name: 'My tags' })).getByText('Select tags')).toBeInTheDocument();
  });

  it('sends the full selection when a checkbox is toggled on or off', async () => {
    const { user, onChange } = renderSelect();
    await user.click(screen.getByRole('button', { name: 'My tags' }));

    await user.click(await screen.findByRole('checkbox', { name: 'Mobility' }));
    expect(onChange).toHaveBeenLastCalledWith(['t-1', 't-2']);

    await user.click(screen.getByRole('checkbox', { name: 'Rehab' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('closes the popover and asks the parent to create a tag', async () => {
    const { user, onCreateClick } = renderSelect();
    await user.click(screen.getByRole('button', { name: 'My tags' }));
    await user.click(await screen.findByRole('button', { name: 'Create tag' }));

    expect(onCreateClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('locks the checkboxes while a write is in flight and flags an invalid or disabled trigger', async () => {
    const { user } = renderSelect({ itemsDisabled: true, invalid: true });
    expect(screen.getByRole('button', { name: 'My tags' })).toHaveAttribute('data-invalid', 'true');
    await user.click(screen.getByRole('button', { name: 'My tags' }));
    expect(await screen.findByRole('checkbox', { name: 'Rehab' })).toBeDisabled();
  });

  it('is not openable when disabled', () => {
    renderSelect({ disabled: true });
    expect(screen.getByRole('button', { name: 'My tags' })).toBeDisabled();
  });

  it('shows no colour dots for the neutral variant and one per tag for the coloured variant', async () => {
    const neutral = renderSelect();
    await neutral.user.click(screen.getByRole('button', { name: 'My tags' }));
    const neutralItem = (await screen.findByRole('checkbox', { name: 'Rehab' })).closest('label');
    expect(neutralItem?.querySelector('span.rounded-full')).toBeNull();
    neutral.unmount();

    const coloured = renderSelect({ variant: 'colored' });
    await coloured.user.click(screen.getByRole('button', { name: 'My tags' }));
    const colouredItem = (await screen.findByRole('checkbox', { name: 'Rehab' })).closest('label');
    expect(colouredItem?.querySelector('span.rounded-full')).not.toBeNull();
  });
});
