import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import FilterDropdown from '@/components/library/FilterDropdown';
import { renderWithProviders } from '@/test/render';

const OPTIONS = [
  { value: 1, label: 'One', leading: <span data-testid="dot-1" />, trailing: <button type="button">{'Edit One'}</button> },
  { value: 2, label: 'Two' },
  { value: 3, label: 'Three' },
];

function Harness({ initial = [] as number[], max }: { initial?: number[]; max?: number }) {
  const [selected, setSelected] = useState<number[]>(initial);
  return (
    <FilterDropdown
      label="Numbers"
      options={OPTIONS}
      selected={selected}
      onChange={setSelected}
      max={max}
      maxLabel="At most 2"
      footer={<span>{'Footer'}</span>}
    />
  );
}

describe('FilterDropdown', () => {
  it('toggles number values, shows the count and renders the row and footer slots', async () => {
    const { user } = renderWithProviders(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Numbers' }));
    expect(screen.getByTestId('dot-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit One' })).toBeInTheDocument();
    expect(screen.getByText('Footer')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Two' }));
    await user.click(screen.getByRole('checkbox', { name: 'Three' }));
    expect(screen.getByRole('checkbox', { name: 'Two' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Numbers2' })).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Two' }));
    expect(screen.getByRole('button', { name: 'Numbers1' })).toBeInTheDocument();
  });

  it('disables unchecked options at the limit and says so', async () => {
    const { user } = renderWithProviders(<Harness initial={[1, 2]} max={2} />);

    await user.click(screen.getByRole('button', { name: 'Numbers2' }));
    expect(screen.getByRole('checkbox', { name: 'Three' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'One' })).toBeEnabled();
    expect(screen.getByText('At most 2')).toBeInTheDocument();
  });

  it('shows a loading line and no footer while pending, and the empty label without options', async () => {
    const { user, unmount } = renderWithProviders(
      <FilterDropdown label="Tags" options={[]} selected={[]} onChange={() => undefined} isPending footer={<span>{'Footer'}</span>} />,
    );
    await user.click(screen.getByRole('button', { name: 'Tags' }));
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText('Footer')).not.toBeInTheDocument();
    unmount();

    const empty = renderWithProviders(
      <FilterDropdown label="Tags" options={[]} selected={[]} onChange={() => undefined} emptyLabel="No tags" footer={<span>{'Footer'}</span>} />,
    );
    await empty.user.click(screen.getByRole('button', { name: 'Tags' }));
    expect(screen.getByText('No tags')).toBeInTheDocument();
    expect(screen.getByText('Footer')).toBeInTheDocument();
  });
});
