import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SubscriptionStatus } from '@/api/generated';
import SidebarPlanRow from '@/components/subscription/SidebarPlanRow';
import { renderWithProviders } from '@/test/render';

const BAR_SELECTOR = '.bg-sidebar';

describe('SidebarPlanRow', () => {
  it('shows a plural client count and no bar on an unlimited plan', () => {
    renderWithProviders(<SidebarPlanRow planName="Pro" status={SubscriptionStatus.Active} used={12} limit={null} />);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('12 clients');
    expect(link.querySelector(BAR_SELECTOR)).toBeNull();
  });

  it('shows used of limit and a bar on a limited plan', () => {
    renderWithProviders(<SidebarPlanRow planName="Free" status={SubscriptionStatus.Active} used={3} limit={5} />);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('3 of 5 clients');
    expect(link.querySelector(BAR_SELECTOR)).not.toBeNull();
  });

  it('truncates a long plan name (class check; jsdom has no layout)', () => {
    const name = 'An extremely long plan name that cannot possibly fit the sidebar';
    renderWithProviders(<SidebarPlanRow planName={name} status={SubscriptionStatus.Active} used={1} limit={5} />);
    expect(screen.getByText(name)).toHaveClass('truncate', 'min-w-0');
  });

  it('shows the alert icon and the payment failed text when past due', () => {
    renderWithProviders(<SidebarPlanRow planName="Pro" status={SubscriptionStatus.PastDue} used={3} limit={5} />);
    const text = screen.getByText('Payment failed');
    expect(text).toHaveClass('text-sidebar-error');
    expect(text.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByRole('link').querySelector('.bg-sidebar-error')).not.toBeNull();
  });
});
