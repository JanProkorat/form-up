import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ListChip from '@/components/library/ListChip';

describe('ListChip', () => {
  it('is filled by default and outlined on request, with the same text colour', () => {
    render(
      <>
        <ListChip>{'Chest'}</ListChip>
        <ListChip emphasis="outline">{'Back'}</ListChip>
      </>,
    );
    const filled = screen.getByText('Chest').parentElement;
    const outline = screen.getByText('Back').parentElement;
    expect(filled).toHaveClass('bg-tag-chip', 'text-tag-chip-foreground');
    expect(outline).toHaveClass('border', 'border-line', 'text-tag-chip-foreground');
    expect(outline).not.toHaveClass('bg-tag-chip');
  });

  it('renders a leading icon hidden from assistive technology', () => {
    render(<ListChip icon={<svg data-testid="icon" />}>{'Beginner'}</ListChip>);
    expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true');
  });
});
