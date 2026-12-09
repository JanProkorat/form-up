import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { PendingRowKind } from '@/api/generated';
import {
  busyOverview,
  calmFixture,
  client,
  dashboardClient,
  pendingRow,
  proSubscription,
  quietOverview,
  renderCoachOverview,
  serveCoachOverview,
} from '@/test/coachOverview';
import { pinNow } from '@/test/planPicker';

const region = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  window.localStorage.removeItem('coachOverview.setupHidden.00000000-0000-0000-0000-000000000001');
});

describe('Overview page', () => {
  it('greets the coach by name, with no label above the title', async () => {
    serveCoachOverview();
    renderCoachOverview();

    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(await screen.findByText(/^Good (morning|afternoon|evening), Test\. Here is what needs you today\.$/)).toBeInTheDocument();
  });

  it('welcomes a coach who has never had a client', async () => {
    serveCoachOverview({ ...calmFixture(), overview: { ...quietOverview(), checklist: { profileComplete: true, hasAnyClient: false } } });
    renderCoachOverview();

    expect(await screen.findByText('Welcome to Form Up, Test. A few steps get you ready for your first client.')).toBeInTheDocument();
  });

  it('keeps every other block on screen while one fails and while one is still loading', async () => {
    serveCoachOverview({ overview: 'error', dashboard: 'never' });
    renderCoachOverview();

    const needs = await waitFor(() => {
      const block = region('Needs you');
      expect(within(block).getByRole('alert')).toBeInTheDocument();
      return block;
    });
    expect(within(needs).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(region('Get set up')).getByRole('alert')).toBeInTheDocument();
    // Counts, quick actions and the slots card are untouched; client activity is still loading.
    expect(await within(region('Clients at a glance')).findByText('18')).toBeInTheDocument();
    expect(within(region('Quick actions')).getByRole('button', { name: 'Invite client' })).toBeInTheDocument();
    expect(within(region('Client activity')).getByTestId('overview-loading')).toBeInTheDocument();
  });
});

describe('Needs you', () => {
  it('lists the rows in board order with count, up to three names and a link', async () => {
    serveCoachOverview();
    const { user, router } = renderCoachOverview();

    const needs = region('Needs you');
    await within(needs).findByText('2 clients want to work with you');
    // The names come from their own queries, a beat after the counts.
    for (const name of ['Petra Mala', 'Ondrej Kucera', 'Karel Svoboda', 'Old Client']) {
      await within(needs).findByRole('link', { name });
    }
    const rows = within(needs).getAllByRole('listitem');
    expect(rows).toHaveLength(8);
    expect(needs).toHaveTextContent('8 items');
    const titles = [
      '2 clients want to work with you',
      '5 check-ins to review',
      '2 payments overdue',
      '2 check-ins missing',
      '3 plans end within 14 days',
      '1 offline change clashed with yours',
      '4 new form answers',
      '3 clients outside plan',
    ];
    titles.forEach((title, index) => expect(rows[index]).toHaveTextContent(title));

    expect(rows[0]).toHaveTextContent('Join requests from Eva Horakova, Tomas Benes');
    // Five check-ins, two names listed.
    expect(rows[1]).toHaveTextContent('Answered: Petra Mala, Jan Novotny +3 more');
    expect(within(rows[1]).getByRole('link', { name: 'Petra Mala' })).toHaveAttribute('href', '/clients/c-1');
    expect(rows[2]).toHaveTextContent(/Lucie Dvorakova \(.*1,500.*, due Nov 24\), Adam Prochazka \(.*2,400.*, due Nov 28\)/);
    expect(within(rows[2]).getByRole('link', { name: 'Lucie Dvorakova' })).toHaveAttribute('href', '/clients/pay-1/payment');
    expect(within(rows[6]).getByRole('link', { name: 'Form Client' })).toHaveAttribute('href', '/clients/form-1/forms');
    expect(rows[6]).toHaveTextContent('+2 more');

    const hrefs = within(needs)
      .getAllByRole('link', { name: /^(Open|Review)/ })
      .map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual([
      '/clients?tab=Pending',
      '/check-ins?status=notReviewed',
      '/clients/pay-1/payment',
      '/check-ins?status=missed',
      '/clients?plan=EndingSoon',
      '/clients/conf-1',
      '/clients/form-1/forms',
      '/clients?tab=OutsidePlan',
    ]);

    await user.click(within(rows[2]).getByRole('link', { name: 'Open payments' }));
    expect(router.state.location.pathname).toBe('/clients/pay-1/payment');
    // The client page's back arrow reads this and returns to the overview.
    expect(router.state.location.state).toEqual({ returnTo: '/overview' });
  });

  it('sends a client name link back to the overview', async () => {
    serveCoachOverview();
    const { user, router } = renderCoachOverview();

    const needs = region('Needs you');
    await user.click(await within(needs).findByRole('link', { name: 'Petra Mala' }));
    expect(router.state.location.pathname).toBe('/clients/c-1');
    expect(router.state.location.state).toEqual({ returnTo: '/overview' });
  });

  it('hides zero-count rows and the overdue row when the plan has no payments', async () => {
    const { overduePayments: _overdue, ...withoutPayments } = busyOverview();
    void _overdue;
    serveCoachOverview({
      overview: { ...withoutPayments, unseenFormAnswers: { count: 0, clientCount: 0, items: [] } },
      tabCounts: { all: 10, inPlan: 10, outsidePlan: 0, pending: 0 },
      filterCounts: { newCheckIns: 0, missingCheckIns: 1, endingSoon: 0 },
      pending: [],
    });
    renderCoachOverview();

    const needs = region('Needs you');
    await within(needs).findByText('1 check-in missing');
    const rows = within(needs).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('1 check-in missing'),
      expect.stringContaining('1 offline change clashed with yours'),
    ]);
    expect(needs).toHaveTextContent('2 items');
    expect(needs).not.toHaveTextContent('overdue');
  });

  it('shows All clear when nothing needs the coach, and asks for no client names', async () => {
    const state = serveCoachOverview({
      overview: quietOverview(),
      tabCounts: { all: 10, inPlan: 10, outsidePlan: 0, pending: 0 },
      filterCounts: { newCheckIns: 0, missingCheckIns: 0, endingSoon: 0 },
      pending: [pendingRow(PendingRowKind.Invite, 'i-1', 'Invited', 'One')],
    });
    renderCoachOverview();

    const needs = region('Needs you');
    expect(await within(needs).findByText('All clear')).toBeInTheDocument();
    expect(within(needs).queryAllByRole('listitem')).toHaveLength(0);
    // Invites wait on the client: they are not a Needs you row.
    expect(needs).not.toHaveTextContent('want to work with you');
    expect(state.nameRequests).toEqual([]);
  });

  it('asks for names only for rows whose count is above zero', async () => {
    const state = serveCoachOverview({
      overview: quietOverview(),
      tabCounts: { all: 10, inPlan: 10, outsidePlan: 0, pending: 0 },
      filterCounts: { newCheckIns: 0, missingCheckIns: 2, endingSoon: 1 },
      pending: [],
    });
    renderCoachOverview();

    await within(region('Needs you')).findByText('2 check-ins missing');
    await waitFor(() => expect(state.nameRequests.slice().sort()).toEqual(['endingSoon', 'missingCheckIns']));
  });

  it('keeps a row and its count when its name list fails', async () => {
    serveCoachOverview({ names: { missingCheckIns: 'error', newCheckIns: [client('c-1', 'Petra', 'Mala')] } });
    renderCoachOverview();

    const needs = region('Needs you');
    const missing = (await within(needs).findByText('2 check-ins missing')).closest('li');
    expect(missing).not.toBeNull();
    await within(needs).findByRole('link', { name: 'Petra Mala' });
    expect(missing).not.toHaveTextContent('Did not answer');
    expect(within(needs).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows its own loading state while the overview loads, without holding up the glance counts', async () => {
    serveCoachOverview({ overview: 'never' });
    renderCoachOverview();

    expect(within(region('Needs you')).getByTestId('overview-loading')).toBeInTheDocument();
    expect(await within(region('Clients at a glance')).findByText('18')).toBeInTheDocument();
  });

  it('retries a failed overview load', async () => {
    const state = serveCoachOverview({ overview: 'error' });
    const { user } = renderCoachOverview();

    const needs = region('Needs you');
    await within(needs).findByRole('alert');
    await user.click(within(needs).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(state.overviewRequests).toBe(2));
  });

  it('shows an error with a retry when the client counts fail, and leaves activity and quick actions alone', async () => {
    serveCoachOverview({ counts: 'error', dashboard: { clients: [] } });
    renderCoachOverview();

    const needs = region('Needs you');
    await within(needs).findByRole('alert');
    expect(await within(region('Clients at a glance')).findByText('Could not load the client counts.')).toBeInTheDocument();
    // The slots card has its own query.
    expect(await within(region('Clients at a glance')).findByText('21')).toBeInTheDocument();
    expect(await within(region('Client activity')).findByText(/Compliance, quiet clients and streaks show here/)).toBeInTheDocument();
    expect(within(region('Quick actions')).getByRole('button', { name: 'Open inbox' })).toBeInTheDocument();
    expect(within(needs).getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});

describe('Clients at a glance', () => {
  it('shows slots used of allowed, the plan name and the pending split', async () => {
    serveCoachOverview();
    renderCoachOverview();

    const glance = region('Clients at a glance');
    expect(await within(glance).findByText('4 slots left on Pro')).toBeInTheDocument();
    expect(within(glance).getByRole('progressbar', { name: 'Client slots' })).toHaveAttribute('aria-valuenow', '21');
    expect(glance).toHaveTextContent('/ 25');
    expect(glance).toHaveTextContent('Clients with an active plan');
    expect(glance).toHaveTextContent('Plan ended; read-only for the client');
    expect(glance).toHaveTextContent('2 requests · 2 invites sent');
    expect(glance).not.toHaveTextContent('Paused');
    expect(within(glance).getByRole('link', { name: 'All clients' })).toHaveAttribute('href', '/clients');
  });

  it('shows the count alone, with no bar, on an unlimited plan', async () => {
    const { clientLimit: _limit, ...unlimited } = proSubscription;
    void _limit;
    serveCoachOverview({ subscription: unlimited });
    renderCoachOverview();

    const glance = region('Clients at a glance');
    expect(await within(glance).findByText('Unlimited on Pro')).toBeInTheDocument();
    expect(within(glance).queryByRole('progressbar')).not.toBeInTheDocument();
    expect(glance).not.toHaveTextContent('/ 25');
  });

  it('shows the board hint when nothing is pending', async () => {
    serveCoachOverview({ tabCounts: { all: 0, inPlan: 0, outsidePlan: 0, pending: 0 }, pending: [] });
    renderCoachOverview();

    expect(await within(region('Clients at a glance')).findByText('Requests and invites waiting for an answer')).toBeInTheDocument();
  });

  it('shows an error on the slots card only when the subscription fails', async () => {
    serveCoachOverview({ subscription: 'error' });
    renderCoachOverview();

    const glance = region('Clients at a glance');
    expect(await within(glance).findByRole('alert')).toHaveTextContent('Could not load your plan.');
    expect(await within(glance).findByText('18')).toBeInTheDocument();
    expect(within(glance).getAllByRole('alert')).toHaveLength(1);
  });

  it('shows loading placeholders while the counts load', () => {
    serveCoachOverview({ subscription: 'never' });
    renderCoachOverview();

    expect(within(region('Clients at a glance')).getAllByTestId('overview-loading').length).toBeGreaterThan(0);
  });
});

describe('Quick actions', () => {
  it('opens the invite drawer and the form dialog, and goes to the inbox', async () => {
    serveCoachOverview();
    const { user, router } = renderCoachOverview();

    const quick = region('Quick actions');
    await user.click(within(quick).getByRole('button', { name: 'Invite client' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(quick).getByRole('button', { name: 'New form' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(quick).getByRole('button', { name: 'Open inbox' }));
    expect(router.state.location.pathname).toBe('/inbox');
  });

  it('opens the nutrition plan template sheet straight from New plan for a nutritionist-only coach', async () => {
    serveCoachOverview({ coachRoles: ['Nutritionist'] });
    const { user } = renderCoachOverview('en', ['Nutritionist']);

    await user.click(await within(region('Quick actions')).findByRole('button', { name: 'New plan' }));

    expect(await screen.findByText(/you'll fill the meals in the editor/)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('opens the New training template drawer straight from New plan for a trainer-only coach', async () => {
    serveCoachOverview({ coachRoles: ['Trainer'] });
    const { user } = renderCoachOverview('en', ['Trainer']);

    await user.click(await within(region('Quick actions')).findByRole('button', { name: 'New plan' }));

    expect(await screen.findByText(/you'll fill the sessions in the editor/)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('lets a coach with both roles choose between a nutrition plan and a training plan', async () => {
    serveCoachOverview();
    const { user } = renderCoachOverview();
    const quick = region('Quick actions');

    await user.click(await within(quick).findByRole('button', { name: 'New plan' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Nutrition plan' }));
    expect(await screen.findByText(/you'll fill the meals in the editor/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(quick).getByRole('button', { name: 'New plan' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Training plan' }));
    expect(await screen.findByText(/you'll fill the sessions in the editor/)).toBeInTheDocument();
  });
});

describe('Client activity', () => {
  it('loads on its own: the other blocks render while it is still waiting', async () => {
    const state = serveCoachOverview({ dashboard: 'never' });
    renderCoachOverview();

    expect(await within(region('Needs you')).findByText('2 clients want to work with you')).toBeInTheDocument();
    expect(await within(region('Clients at a glance')).findByText('18')).toBeInTheDocument();
    expect(within(region('Client activity')).getByTestId('overview-loading')).toBeInTheDocument();
    expect(state.dashboardRequests).toBe(1);
  });

  it('fails on its own with a retry, and the other blocks stay up', async () => {
    const state = serveCoachOverview({ dashboard: 'error' });
    const { user } = renderCoachOverview();

    const activity = region('Client activity');
    expect(await within(activity).findByRole('alert')).toHaveTextContent('Could not load client activity.');
    expect(await within(region('Needs you')).findByText('2 clients want to work with you')).toBeInTheDocument();
    expect(within(region('Needs you')).queryByRole('alert')).not.toBeInTheDocument();

    await user.click(within(activity).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(state.dashboardRequests).toBe(2));
  });

  it('shows the empty copy when no client has a plan', async () => {
    serveCoachOverview({
      dashboard: { clients: [dashboardClient({ publicId: 'd-1', firstName: 'Planless', activeNutritionPlansCount: 0, hasActiveTrainingPlan: false })] },
    });
    renderCoachOverview();

    expect(
      await within(region('Client activity')).findByText('Compliance, quiet clients and streaks show here once your first client starts a plan.'),
    ).toBeInTheDocument();
  });

  it('averages compliance and workouts over clients with a plan, lists quiet clients and streaks', async () => {
    pinNow();
    serveCoachOverview({
      dashboard: {
        clients: [
          dashboardClient({
            publicId: 'a',
            firstName: 'Barbora',
            lastName: 'Simkova',
            compliancePercent: 90,
            workoutsCompleted: 4,
            workoutsPlanned: 5,
            lastActivityAt: '2026-11-16T12:00:00Z',
          }),
          dashboardClient({
            publicId: 'b',
            firstName: 'Petra',
            lastName: 'Mala',
            compliancePercent: 70,
            workoutsCompleted: 2,
            workoutsPlanned: 3,
            currentStreak: 21,
            lastActivityAt: '2026-11-24T12:00:00Z',
          }),
          dashboardClient({ publicId: 'e', firstName: 'Nolog', lastName: 'Yet', compliancePercent: 50, lastActivityAt: null }),
          // Neither of these counts: archived, and no plan.
          dashboardClient({ publicId: 'x', firstName: 'Archived', compliancePercent: 0, isActive: false }),
          dashboardClient({ publicId: 'y', firstName: 'Planless', compliancePercent: 0, activeNutritionPlansCount: 0 }),
        ],
      },
    });
    renderCoachOverview();

    const activity = region('Client activity');
    expect(await within(activity).findByText('70 %')).toBeInTheDocument();
    expect(within(activity).getByText('6 / 8')).toBeInTheDocument();

    const quiet = within(activity).getByRole('heading', { name: 'Quiet for 5+ days' }).nextElementSibling as HTMLElement;
    const quietRows = within(quiet).getAllByRole('listitem');
    expect(quietRows).toHaveLength(2);
    expect(quietRows[0]).toHaveTextContent('Nolog Yet');
    expect(quietRows[0]).toHaveTextContent('Nothing logged yet');
    expect(quietRows[1]).toHaveTextContent('Barbora Simkova');
    expect(quietRows[1]).toHaveTextContent('Last log 9 days ago');
    expect(quietRows[1]).toHaveTextContent('90 %');

    const streaks = within(activity).getByRole('heading', { name: 'Longest streaks' }).nextElementSibling as HTMLElement;
    const streakRows = within(streaks).getAllByRole('listitem');
    expect(streakRows).toHaveLength(1);
    expect(streakRows[0]).toHaveTextContent('Petra Mala');
    expect(streakRows[0]).toHaveTextContent('21 days');
    expect(within(streakRows[0]).getByRole('link', { name: 'Petra Mala' })).toHaveAttribute('href', '/clients/b');
  });
});

describe('Setup checklist', () => {
  it('shows progress and every step for a new coach, and every step stays optional', async () => {
    serveCoachOverview({
      ...calmFixture(),
      overview: { ...quietOverview(), checklist: { profileComplete: true, bankAccountSet: false, hasPackage: false, hasAnyClient: false } },
    });
    const { user } = renderCoachOverview();

    const setup = region('Get set up');
    expect(await within(setup).findByText('1 of 4 done')).toBeInTheDocument();
    expect(within(setup).getByText('Every step is optional. Do them in any order.')).toBeInTheDocument();
    expect(within(setup).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(within(setup).getByText('Done')).toBeInTheDocument();
    expect(within(setup).getByRole('link', { name: 'Add account' })).toHaveAttribute('href', '/settings');
    expect(within(setup).getByRole('link', { name: 'New package' })).toHaveAttribute('href', '/packages');

    await user.click(within(setup).getByRole('button', { name: 'Invite client' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('locks the bank and package steps on a plan without them, and counts only the other two', async () => {
    serveCoachOverview({
      ...calmFixture(),
      overview: { ...quietOverview(), checklist: { profileComplete: false, bankAccountSet: false, hasPackage: false, hasAnyClient: false } },
      subscription: { ...proSubscription, planCode: 'free', nameEn: 'Free', features: { canUsePayments: false, canUsePackages: false } },
    });
    renderCoachOverview();

    const setup = region('Get set up');
    expect(await within(setup).findByText('0 of 2 done')).toBeInTheDocument();
    expect(within(setup).getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2');
    expect(await within(setup).findAllByText('Not included in your plan')).toHaveLength(2);
    expect(within(setup).queryByRole('link', { name: 'Add account' })).not.toBeInTheDocument();
    expect(within(setup).queryByRole('link', { name: 'New package' })).not.toBeInTheDocument();
    expect(within(setup).getByRole('link', { name: 'Open profile' })).toBeInTheDocument();
    expect(within(setup).getByRole('button', { name: 'Invite client' })).toBeInTheDocument();
  });

  it('is gone once every step the plan includes is done, whatever the locked ones say', async () => {
    serveCoachOverview({
      ...calmFixture(),
      overview: { ...quietOverview(), checklist: { profileComplete: true, bankAccountSet: false, hasPackage: false, hasAnyClient: true } },
      subscription: { ...proSubscription, features: { canUsePayments: false, canUsePackages: false } },
    });
    renderCoachOverview();

    await within(region('Needs you')).findByText('All clear');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Get set up' })).not.toBeInTheDocument());
  });

  it('is hidden with the X, and stays hidden after a remount', async () => {
    serveCoachOverview({ ...calmFixture(), overview: { ...quietOverview(), checklist: { profileComplete: true, hasAnyClient: false } } });
    const first = renderCoachOverview();

    const setup = await screen.findByRole('region', { name: 'Get set up' });
    await first.user.click(within(setup).getByRole('button', { name: 'Hide setup steps' }));
    expect(screen.queryByRole('region', { name: 'Get set up' })).not.toBeInTheDocument();
    first.unmount();

    serveCoachOverview({ ...calmFixture(), overview: { ...quietOverview(), checklist: { profileComplete: true, hasAnyClient: false } } });
    renderCoachOverview();
    await within(region('Needs you')).findByText('All clear');
    expect(screen.queryByRole('region', { name: 'Get set up' })).not.toBeInTheDocument();
  });

  it('is gone once every step is done', async () => {
    serveCoachOverview(calmFixture());
    renderCoachOverview();

    await within(region('Needs you')).findByText('All clear');
    expect(screen.queryByRole('region', { name: 'Get set up' })).not.toBeInTheDocument();
  });

  it('shows its own loading state while the overview loads', () => {
    serveCoachOverview({ overview: 'never' });
    renderCoachOverview();

    expect(within(region('Get set up')).getByTestId('overview-loading')).toBeInTheDocument();
  });
});
