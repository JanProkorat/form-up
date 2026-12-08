import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import EditorSidePanel from './EditorSidePanel';

const labels = { tabs: 'Panels', collapse: 'Collapse', expand: 'Expand', openTab: (name: string) => `Open ${name}` };
const tabs = [{ id: 'a', label: 'Alpha', icon: Plus, content: null }] as const;

function Harness() {
  const [open, setOpen] = useState(true);
  return <EditorSidePanel tabs={tabs} tab="a" onTabChange={() => {}} open={open} onOpenChange={setOpen} labels={labels} />;
}

function mockViewport(desktop: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: desktop,
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      }) satisfies MediaQueryList,
  );
}

describe('EditorSidePanel Escape', () => {
  afterEach(() => vi.restoreAllMocks());

  it('closes the overlay on Escape below md and moves focus to the expand button', async () => {
    mockViewport(false);
    render(<Harness />);
    expect(screen.getByRole('complementary', { name: 'Alpha' })).not.toHaveAttribute('inert');

    await userEvent.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: 'Expand' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Expand' })).toBeVisible();
    expect(document.querySelector('aside')).toHaveAttribute('inert');
  });

  it('leaves the pushing panel open on Escape from md up', async () => {
    mockViewport(true);
    render(<Harness />);

    await userEvent.keyboard('{Escape}');

    expect(document.querySelector('aside')).not.toHaveAttribute('inert');
  });
});
