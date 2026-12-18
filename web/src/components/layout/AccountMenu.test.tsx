import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import AccountMenu from '@/components/layout/AccountMenu';
import { serveCoachShell } from '@/test/adminOnlyAccess';
import { renderWithProviders } from '@/test/render';

describe('AccountMenu card', () => {
  it('shows a dual-role coach both role words, the full names on hover and the plan chip', async () => {
    serveCoachShell(['Trainer', 'Nutritionist']);
    renderWithProviders(<AccountMenu />, { auth: { roles: ['Trainer', 'Nutritionist'] } });

    const chip = await screen.findByTestId('sidebar-plan-chip');
    expect(chip).toHaveTextContent('Free');
    expect(chip).toHaveAttribute('title', 'Free');

    const card = screen.getByRole('button');
    const roleRow = within(card).getByTitle('Personal trainer · Nutritionist');
    expect(roleRow).toHaveTextContent('Trainer');
    expect(roleRow).toHaveTextContent('Nutrition');
  });

  it('shows an admin-only account no plan chip', () => {
    renderWithProviders(<AccountMenu />, { auth: { roles: ['Admin'] } });

    expect(screen.getByTitle('Admin')).toHaveTextContent('Admin');
    expect(screen.queryByTestId('sidebar-plan-chip')).toBeNull();
  });
});
