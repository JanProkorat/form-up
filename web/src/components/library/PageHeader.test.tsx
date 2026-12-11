import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PageHeader, { PageEyebrow } from '@/components/library/PageHeader';

describe('PageHeader', () => {
  it('shows the section label above the title in the nutrition colour by default', () => {
    render(<PageHeader eyebrow="Nutrition" title="Recipes" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument();
    expect(screen.getByText('Nutrition')).toHaveClass('text-nutrition');
  });

  it('uses the training colour for a training page', () => {
    render(<PageEyebrow label="Training" tone="training" />);

    const label = screen.getByText('Training');
    expect(label).toHaveClass('text-training');
    expect(label).not.toHaveClass('text-nutrition');
    expect(label.querySelector('[aria-hidden="true"]')).toHaveClass('bg-training');
  });
});
