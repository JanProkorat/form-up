import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SubscriptionStatus } from '@/api/generated';
import SidebarPlanAlert from '@/components/subscription/SidebarPlanAlert';
import { KEEP_CLIENTS_PATH, PLAN_BILLING_PATH } from '@/components/subscription/planLinks';
import { renderWithProviders } from '@/test/render';

describe('SidebarPlanAlert', () => {
  it('renders nothing below 80% of the client limit', () => {
    renderWithProviders(<SidebarPlanAlert planName="Start" status={SubscriptionStatus.Active} used={7} limit={10} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders nothing on an unlimited plan', () => {
    renderWithProviders(<SidebarPlanAlert planName="Pro" status={SubscriptionStatus.Active} used={500} limit={null} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('warns from 80% of the limit and links to plan and billing', () => {
    renderWithProviders(<SidebarPlanAlert planName="Start" status={SubscriptionStatus.Active} used={8} limit={10} />);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('8 of 10 clients');
    expect(link).toHaveTextContent('Upgrade');
    expect(link).toHaveAttribute('href', PLAN_BILLING_PATH);
    expect(screen.getByText('Upgrade')).toHaveClass('text-sidebar-warning');
  });

  it('shows payment failed in the error colour when past due, even below the limit', () => {
    renderWithProviders(<SidebarPlanAlert planName="Start" status={SubscriptionStatus.PastDue} used={1} limit={10} />);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('Payment failed');
    expect(link).toHaveAttribute('href', PLAN_BILLING_PATH);
    expect(screen.getByText('Fix it')).toHaveClass('text-sidebar-error');
  });

  it('links a lapsed coach to the keep-clients screen', () => {
    renderWithProviders(
      <SidebarPlanAlert planName="Free" status={SubscriptionStatus.Active} used={2} limit={10} lapsed />,
    );
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('Choose clients to keep');
    expect(link).toHaveAttribute('href', KEEP_CLIENTS_PATH);
  });
});
