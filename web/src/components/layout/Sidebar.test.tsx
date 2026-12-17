import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import Sidebar from '@/components/layout/Sidebar';
import { recordRequests, serveCoachShell } from '@/test/adminOnlyAccess';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const COACH_ONLY_ENTRIES = ['Clients', 'Inbox', 'Forms', 'Automations', 'Check-ins', 'Packages'];
const ADMIN_ENTRIES = ['Overview', 'Plans', 'Promotions', 'Coaches', 'Reports'];
/** The admin entries that carry no coach look-alike: the coach sidebar has its own "Overview". */
const ADMIN_ONLY_ENTRIES = ADMIN_ENTRIES.filter((name) => name !== 'Overview');

function navLinkNames(): string[] {
  const nav = screen.getByRole('navigation');
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent ?? '');
}

/** Section headers only: the account card's role line can carry the same word ("Nutrition"). */
function sectionHeaders(text: string): HTMLElement[] {
  return screen.getAllByText(text).filter((el) => el.closest('button') === null);
}

describe('Sidebar entries per role', () => {
  it("groups a nutritionist's entries as Clients, Nutrition and Business, in order", async () => {
    serveCoachShell(['Nutritionist']);
    const { container } = renderWithProviders(<Sidebar />, { auth: { roles: ['Nutritionist'] } });

    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    // A trailing link would be the plan alert in the account area, not a nav entry.
    expect(navLinkNames().slice(0, 10)).toEqual([
      'Overview',
      'Clients',
      'Inbox',
      'Check-ins',
      'Forms',
      'Ingredients',
      'Recipes',
      'Meal plan templates',
      'Packages',
      'Automations',
    ]);
    expect(sectionHeaders('Nutrition')).toHaveLength(1);
    expect(screen.queryByText('Training')).not.toBeInTheDocument();
    expect(screen.getByText('Business')).toBeInTheDocument();
    expect(container.querySelector('svg.lucide-chevron-down')).toBeNull();
  });

  it('shows the unread badge on Inbox', async () => {
    serveCoachShell(['Trainer']);
    server.use(http.get(apiUrl('/conversations/filter-counts'), () => HttpResponse.json({ unreadMessages: 3 })));
    renderWithProviders(<Sidebar />, { auth: { roles: ['Trainer'] } });

    expect(await screen.findByRole('img', { name: '3 unread messages' })).toBeInTheDocument();
  });

  it('shows an admin-only account just the libraries and the Admin section, and sends no coach request', async () => {
    const recorder = recordRequests();
    renderWithProviders(<Sidebar />, { auth: { roles: ['Admin'] } });

    const names = navLinkNames();
    expect(names).toEqual(expect.arrayContaining(['Recipes', 'Ingredients', ...ADMIN_ENTRIES]));
    for (const hidden of [...COACH_ONLY_ENTRIES, 'Meal plan templates', 'Exercises']) {
      expect(names).not.toContain(hidden);
    }
    // Only the admin Overview: the coach Overview is a coach entry.
    expect(names.filter((name) => name === 'Overview')).toHaveLength(1);
    expect(screen.getByText('Nutrition')).toBeInTheDocument();
    expect(screen.queryByText('Business')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Notifications' })).not.toBeInTheDocument();
    // Nothing is fetched: an unregistered request would also fail the test as unhandled.
    expect(recorder.requests).toEqual([]);
    recorder.stop();
  });

  it('shows a trainer a Training section and no nutrition or Admin entries', async () => {
    serveCoachShell(['Trainer']);
    renderWithProviders(<Sidebar />, { auth: { roles: ['Trainer'] } });

    expect(await screen.findByRole('link', { name: 'Exercises' })).toBeInTheDocument();
    const names = navLinkNames();
    expect(names).toEqual(expect.arrayContaining(COACH_ONLY_ENTRIES));
    expect(names[0]).toBe('Overview');
    expect(screen.getByText('Training')).toBeInTheDocument();
    expect(screen.queryByText('Nutrition')).not.toBeInTheDocument();
    for (const hidden of ['Recipes', 'Ingredients', 'Meal plan templates', ...ADMIN_ONLY_ENTRIES]) {
      expect(names).not.toContain(hidden);
    }
  });

  it('lists Training templates after Sessions for a trainer, and not for a nutritionist-only coach', async () => {
    serveCoachShell(['Trainer']);
    const { unmount } = renderWithProviders(<Sidebar />, { auth: { roles: ['Trainer'] } });

    expect(await screen.findByRole('link', { name: 'Training templates' })).toHaveAttribute('href', '/training-templates');
    const names = navLinkNames();
    expect(names.indexOf('Training templates')).toBe(names.indexOf('Sessions') + 1);
    unmount();

    serveCoachShell(['Nutritionist']);
    renderWithProviders(<Sidebar />, { auth: { roles: ['Nutritionist'] } });
    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    expect(navLinkNames()).not.toContain('Training templates');
  });

  it('shows a nutritionist the coach entries and all three Nutrition entries', async () => {
    serveCoachShell(['Nutritionist']);
    renderWithProviders(<Sidebar />, { auth: { roles: ['Nutritionist'] } });

    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    const names = navLinkNames();
    expect(names).toEqual(expect.arrayContaining([...COACH_ONLY_ENTRIES, 'Recipes', 'Ingredients', 'Meal plan templates']));
    for (const hidden of ADMIN_ONLY_ENTRIES) {
      expect(names).not.toContain(hidden);
    }
  });

  it('shows an admin who is also a nutritionist everything, Admin section included', async () => {
    serveCoachShell(['Nutritionist']);
    renderWithProviders(<Sidebar />, { auth: { roles: ['Admin', 'Nutritionist'] } });

    expect(await screen.findByRole('link', { name: 'Plans' })).toBeInTheDocument();
    expect(navLinkNames()).toEqual(
      expect.arrayContaining([...COACH_ONLY_ENTRIES, 'Recipes', 'Ingredients', 'Meal plan templates', ...ADMIN_ENTRIES]),
    );
  });
});

describe('Sidebar sections', () => {
  const DIVIDER = 'div[aria-hidden="true"].border-t';

  it('shows a dual-role coach Clients, Nutrition and Training sections, with Forms under Clients', async () => {
    serveCoachShell(['Trainer', 'Nutritionist']);
    renderWithProviders(<Sidebar />, { auth: { roles: ['Trainer', 'Nutritionist'] } });

    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Exercises' })).toBeInTheDocument();
    const names = navLinkNames();
    expect(names.slice(0, 5)).toEqual(['Overview', 'Clients', 'Inbox', 'Check-ins', 'Forms']);
    expect(names.indexOf('Ingredients')).toBeGreaterThan(names.indexOf('Forms'));
    expect(names.indexOf('Exercises')).toBeGreaterThan(names.indexOf('Meal plan templates'));
    // "Clients" also names a link, so the headers are matched as plain text outside links.
    for (const header of ['Nutrition', 'Training', 'Business']) {
      expect(sectionHeaders(header)).toHaveLength(1);
    }
    expect(screen.getAllByText('Clients').some((el) => el.closest('a') === null)).toBe(true);
    expect(screen.queryByText('Library')).not.toBeInTheDocument();
  });

  it('renders dividers between groups in the collapsed rail only', async () => {
    serveCoachShell(['Trainer', 'Nutritionist']);
    const collapsed = renderWithProviders(<Sidebar collapsed />, { auth: { roles: ['Trainer', 'Nutritionist'] } });

    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    // Four groups (Clients, Nutrition, Training, Business) have three rules between them.
    expect(collapsed.container.querySelectorAll(DIVIDER)).toHaveLength(3);
    collapsed.unmount();

    const expanded = renderWithProviders(<Sidebar />, { auth: { roles: ['Trainer', 'Nutritionist'] } });
    expect(await screen.findByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    expect(expanded.container.querySelectorAll(DIVIDER)).toHaveLength(0);
  });
});

describe('Admin Overview entry', () => {
  it('comes first in the Admin section', () => {
    renderWithProviders(<Sidebar />, { auth: { roles: ['Admin'] }, initialEntries: ['/admin'] });

    const names = navLinkNames();
    expect(names.indexOf('Overview')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('Overview')).toBe(names.indexOf('Plans') - 1);
  });

  it('is current on /admin only, not on the pages below it', () => {
    const { unmount } = renderWithProviders(<Sidebar />, { auth: { roles: ['Admin'] }, initialEntries: ['/admin'] });
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Plans' })).not.toHaveAttribute('aria-current');
    unmount();

    renderWithProviders(<Sidebar />, { auth: { roles: ['Admin'] }, initialEntries: ['/admin/plans'] });
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Plans' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('account menu links per role', () => {
  it('hides profile and settings from an admin-only account but keeps log out reachable', async () => {
    const { user } = renderWithProviders(<Sidebar />, { auth: { roles: ['Admin'] } });

    await user.click(screen.getByRole('button', { name: 'Account menu' }));

    const menu = await screen.findByRole('dialog', { name: 'Account' });
    expect(within(menu).queryByRole('link', { name: 'Your profile' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(within(menu).getByRole('group', { name: 'Theme' })).toBeInTheDocument();
  });

  it('keeps profile and settings for an admin who is also a trainer', async () => {
    serveCoachShell(['Trainer']);
    const { user } = renderWithProviders(<Sidebar />, { auth: { roles: ['Admin', 'Trainer'] } });

    await user.click(await screen.findByRole('button', { name: 'Account menu' }));

    const menu = await screen.findByRole('dialog', { name: 'Account' });
    expect(within(menu).getByRole('link', { name: 'Your profile' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });
});
