import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import TemplateApplyDialog from '@/components/training/templates/editor/TemplateApplyDialog';
import { renderWithProviders } from '@/test/render';

function setup() {
  const handlers = { onCancel: vi.fn(), onAppend: vi.fn(), onOverride: vi.fn() };
  const { user } = renderWithProviders([{ path: '/', element: <TemplateApplyDialog open templateName="Core block" {...handlers} /> }], {
    auth: { roles: ['Trainer'] },
  });
  return { handlers, user };
}

describe('TemplateApplyDialog', () => {
  it('names the template and offers Append, Override and Cancel', async () => {
    setup();
    expect(await screen.findByRole('dialog', { name: 'Apply Core block' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Append' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Override' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it.each([
    ['Append', 'onAppend'],
    ['Override', 'onOverride'],
    ['Cancel', 'onCancel'],
  ] as const)('%s calls only its own handler', async (name, handler) => {
    const { handlers, user } = setup();
    await user.click(await screen.findByRole('button', { name }));
    for (const [key, fn] of Object.entries(handlers)) {
      expect(fn).toHaveBeenCalledTimes(key === handler ? 1 : 0);
    }
  });

  it('Escape cancels', async () => {
    const { handlers, user } = setup();
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    expect(handlers.onCancel).toHaveBeenCalledTimes(1);
  });
});
