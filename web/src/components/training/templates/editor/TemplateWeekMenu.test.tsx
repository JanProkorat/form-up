import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import TemplateAddWeekMenu from '@/components/training/templates/editor/TemplateAddWeekMenu';
import TemplateWeekMenu from '@/components/training/templates/editor/TemplateWeekMenu';
import { renderWithProviders } from '@/test/render';

function renderMenu(overrides: Partial<Parameters<typeof TemplateWeekMenu>[0]> = {}) {
  const handlers = {
    onDuplicate: vi.fn(),
    onInsertAbove: vi.fn(),
    onInsertBelow: vi.fn(),
    onClear: vi.fn(),
    onDelete: vi.fn(),
  };
  const rendered = renderWithProviders(<TemplateWeekMenu weekNumber={2} sessionCount={3} onlyWeek={false} {...handlers} {...overrides} />);
  return { ...rendered, ...handlers };
}

describe('TemplateWeekMenu', () => {
  it('lists the five week actions under the week eyebrow', async () => {
    const { user } = renderMenu();
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));

    expect(await screen.findByText('Week 2')).toBeInTheDocument();
    for (const name of ['Duplicate week', 'Insert week above', 'Insert week below', 'Clear sessions', 'Delete week']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
    }
  });

  it('offers the week note as Add, or Edit once the week has one', async () => {
    const onNote = vi.fn();
    const first = renderMenu({ onNote });
    await first.user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await first.user.click(await screen.findByRole('menuitem', { name: 'Add week note' }));
    expect(onNote).toHaveBeenCalledTimes(1);
    first.unmount();

    const second = renderMenu({ onNote, hasNote: true });
    await second.user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Edit week note' })).toBeInTheDocument();
  });

  it('runs a plain action straight away', async () => {
    const { user, onDuplicate } = renderMenu();
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate week' }));
    expect(onDuplicate).toHaveBeenCalledTimes(1);
  });

  it('asks before deleting a week that has sessions, and deletes only on confirm', async () => {
    const { user, onDelete } = renderMenu();
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete week' }));

    expect(await screen.findByRole('dialog', { name: 'Delete week 2?' })).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete week' }));
    await user.click(await screen.findByRole('button', { name: 'Delete week' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('deletes an empty week without asking', async () => {
    const { user, onDelete } = renderMenu({ sessionCount: 0 });
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete week' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables Delete when it is the only week', async () => {
    const { user } = renderMenu({ onlyWeek: true });
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Delete week' })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('TemplateAddWeekMenu', () => {
  it('offers copy last week first, then progression and an empty week, with the board subtitles', async () => {
    const onCopyLast = vi.fn();
    const { user } = renderWithProviders(
      <TemplateAddWeekMenu weekNumber={9} onCopyLast={onCopyLast} onCopyWithProgression={vi.fn()} onEmpty={vi.fn()}>
        <button type="button">{'Add week'}</button>
      </TemplateAddWeekMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'Add week' }));

    expect(await screen.findByText('Add week 9')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Copy last weekWeek 9 = week 8, same sessions',
      'Copy with progressionSame sessions, +2.5 kg or +1 rep on sets & reps',
      'Empty weekTraining days from Template info, nothing in them',
    ]);
    await user.click(screen.getByRole('menuitem', { name: /Copy last week/ }));
    expect(onCopyLast).toHaveBeenCalledTimes(1);
  });
});
