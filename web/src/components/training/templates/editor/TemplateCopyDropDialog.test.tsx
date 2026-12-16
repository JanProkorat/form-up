import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import TemplateCopyDropDialog, { type CopyDropRequest } from '@/components/training/templates/editor/TemplateCopyDropDialog';
import { renderWithProviders } from '@/test/render';

const BASE: CopyDropRequest = { axis: 'day', from: 'Mon', to: 'Wed', skippedAppend: [], skippedReplace: [], appendBlocked: false };

function setup(drop: CopyDropRequest = BASE) {
  const handlers = { onChoose: vi.fn(), onCancel: vi.fn() };
  const { user } = renderWithProviders([{ path: '/', element: <TemplateCopyDropDialog drop={drop} {...handlers} /> }], {
    auth: { roles: ['Trainer'] },
  });
  return { handlers, user };
}

describe('TemplateCopyDropDialog', () => {
  it('names both weekdays and offers Replace, Append and Cancel', async () => {
    setup();
    expect(await screen.findByRole('dialog', { name: 'Copy onto Wed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Append' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.queryByTestId('template-copy-skipped')).not.toBeInTheDocument();
  });

  it('names the weeks each choice would leave out', async () => {
    setup({ ...BASE, skippedAppend: ['Week 1', 'Week 3'], skippedReplace: ['Week 1'] });
    const note = await screen.findByTestId('template-copy-skipped');
    expect(note).toHaveTextContent('Append leaves out Week 1, Week 3: it would pass 14 sessions.');
    expect(note).toHaveTextContent('Replace leaves out Week 1: it would pass 14 sessions.');
  });

  it('disables Append and says why when it would pass the cap', async () => {
    const { handlers, user } = setup({ ...BASE, axis: 'week', from: 'Week 1', to: 'Week 2', appendBlocked: true });
    expect(await screen.findByTestId('template-copy-skipped')).toHaveTextContent('Append is not possible: Week 2 would pass 14 sessions.');
    const append = screen.getByRole('button', { name: 'Append' });
    expect(append).toBeDisabled();
    await user.click(append);
    expect(handlers.onChoose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeEnabled();
  });

  it.each([
    ['Replace', 'replace'],
    ['Append', 'append'],
  ] as const)('%s passes its choice', async (name, choice) => {
    const { handlers, user } = setup();
    await user.click(await screen.findByRole('button', { name }));
    expect(handlers.onChoose).toHaveBeenCalledWith(choice);
    expect(handlers.onCancel).not.toHaveBeenCalled();
  });

  it('Cancel and Escape call only onCancel', async () => {
    const { handlers, user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await user.keyboard('{Escape}');
    expect(handlers.onCancel).toHaveBeenCalledTimes(2);
    expect(handlers.onChoose).not.toHaveBeenCalled();
  });
});
