/**
 * Shared harness for the coach Overview page tests: payload builders typed with the generated response types, msw
 * handlers for every endpoint the page reads, and a render of the real CoachOverviewPage next to stand-ins for the
 * pages it links to (a test reads the opened location from `router.state.location`).
 */
import { delay } from 'msw';
import {
  PaymentCurrency,
  PendingRowKind,
  type ClientFilterCounts,
  type ClientSummary,
  type ClientTabCounts,
  type GetCoachOverviewResponse,
  type GetMySubscriptionResponse,
  type PendingClientRow,
} from '@/api/generated';
import type { ClientDashboardItem, DashboardSummaryResponse } from '@/api/dashboard';
import CoachOverviewPage from '@/pages/CoachOverviewPage';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { freeSubscription } from '@/test/planPicker';
import { renderWithProviders } from '@/test/render';

/** A payload, a 500, or a request that never answers (to hold a block in its loading state). */
export type Served<T> = T | 'error' | 'never';

export type NameKind = 'newCheckIns' | 'missingCheckIns' | 'endingSoon' | 'outsidePlan';

export interface OverviewFixture {
  overview: Served<GetCoachOverviewResponse>;
  tabCounts: ClientTabCounts;
  filterCounts: ClientFilterCounts;
  /** The page-size-3 name lists; a missing kind answers with no clients. */
  names: Partial<Record<NameKind, Served<ClientSummary[]>>>;
  /** Set to 'error' to fail the counts query itself. */
  counts: 'ok' | 'error';
  pending: Served<PendingClientRow[]>;
  dashboard: Served<DashboardSummaryResponse>;
  subscription: Served<GetMySubscriptionResponse>;
  coachRoles: string[];
}

export interface OverviewState {
  /** The name list asked for by each page-size-3 request, in order. */
  nameRequests: NameKind[];
  /** How many times each endpoint was fetched. */
  overviewRequests: number;
  dashboardRequests: number;
}

export function client(publicId: string, firstName: string, lastName: string): ClientSummary {
  return { publicId, firstName, lastName, isActive: true };
}

/** One row per Needs you source: every count above zero, every list filled. */
export function busyOverview(): GetCoachOverviewResponse {
  return {
    overduePayments: {
      count: 2,
      clientCount: 2,
      items: [
        { clientId: 'pay-1', name: 'Lucie Dvorakova', amount: 1500, currency: PaymentCurrency.CZK, dueDate: '2026-11-24T12:00:00Z' },
        { clientId: 'pay-2', name: 'Adam Prochazka', amount: 2400, currency: PaymentCurrency.CZK, dueDate: '2026-11-28T12:00:00Z' },
      ],
    },
    unseenFormAnswers: { count: 4, clientCount: 3, items: [{ clientId: 'form-1', name: 'Form Client' }] },
    offlineSyncConflicts: { count: 1, clientCount: 1, items: [{ clientId: 'conf-1', name: 'Martina Vesela' }] },
    checklist: { profileComplete: true, bankAccountSet: true, hasPackage: true, hasAnyClient: true },
  };
}

/** Nothing waiting and every checklist step done. */
export function quietOverview(): GetCoachOverviewResponse {
  return {
    overduePayments: { count: 0, clientCount: 0, items: [] },
    unseenFormAnswers: { count: 0, clientCount: 0, items: [] },
    offlineSyncConflicts: { count: 0, clientCount: 0, items: [] },
    checklist: { profileComplete: true, bankAccountSet: true, hasPackage: true, hasAnyClient: true },
  };
}

/** Overrides for a coach with nothing waiting: every Needs you source at zero. */
export function calmFixture(): Partial<OverviewFixture> {
  return {
    overview: quietOverview(),
    tabCounts: { all: 10, inPlan: 10, outsidePlan: 0, pending: 0 },
    filterCounts: { newCheckIns: 0, missingCheckIns: 0, endingSoon: 0 },
    pending: [],
  };
}

export function dashboardClient(overrides: Partial<ClientDashboardItem> & Pick<ClientDashboardItem, 'publicId' | 'firstName'>): ClientDashboardItem {
  return {
    lastName: 'Test',
    email: 'client@example.com',
    isActive: true,
    goal: null,
    compliancePercent: 80,
    currentStreak: 0,
    avgDailyKcal: null,
    todayKcal: null,
    kcalGoal: null,
    workoutsCompleted: null,
    workoutsPlanned: null,
    lastActivityAt: null,
    activeNutritionPlansCount: 1,
    hasActiveTrainingPlan: false,
    ...overrides,
  };
}

export const proSubscription: GetMySubscriptionResponse = {
  ...freeSubscription,
  planCode: 'pro',
  nameEn: 'Pro',
  clientLimit: 25,
  activeClientCount: 21,
};

export function pendingRow(kind: PendingRowKind, publicId: string, firstName: string, lastName: string): PendingClientRow {
  return { kind, publicId, firstName, lastName, email: `${publicId}@example.com` };
}

function answer<T>(served: Served<T>, body: (value: T) => Response) {
  if (served === 'error') return problem(500, 'OVERVIEW_TEST_FAILURE');
  if (served === 'never') return delay('infinite').then(() => problem(500, 'NEVER'));
  return body(served);
}

function nameKindOf(params: URLSearchParams): NameKind | null {
  if (params.get('filter') === 'NewCheckIns') return 'newCheckIns';
  if (params.get('filter') === 'MissingCheckIns') return 'missingCheckIns';
  if (params.get('plan') === 'EndingSoon') return 'endingSoon';
  if (params.get('tab') === 'OutsidePlan') return 'outsidePlan';
  return null;
}

/** Serves every endpoint the page reads. Overrides replace single parts; the rest is a busy, healthy coach. */
export function serveCoachOverview(overrides: Partial<OverviewFixture> = {}): OverviewState {
  const fixture: OverviewFixture = {
    overview: busyOverview(),
    tabCounts: { all: 24, inPlan: 18, outsidePlan: 3, pending: 4 },
    filterCounts: { newCheckIns: 5, missingCheckIns: 2, endingSoon: 3 },
    counts: 'ok',
    names: {
      newCheckIns: [client('c-1', 'Petra', 'Mala'), client('c-2', 'Jan', 'Novotny')],
      missingCheckIns: [client('c-3', 'Ondrej', 'Kucera')],
      endingSoon: [client('c-4', 'Karel', 'Svoboda')],
      outsidePlan: [client('c-5', 'Old', 'Client')],
    },
    pending: [
      pendingRow(PendingRowKind.Request, 'r-1', 'Eva', 'Horakova'),
      pendingRow(PendingRowKind.Request, 'r-2', 'Tomas', 'Benes'),
      pendingRow(PendingRowKind.Invite, 'i-1', 'Invited', 'One'),
      pendingRow(PendingRowKind.Invite, 'i-2', 'Invited', 'Two'),
    ],
    dashboard: { clients: [] },
    subscription: proSubscription,
    coachRoles: ['Trainer', 'Nutritionist'],
    ...overrides,
  };
  const state: OverviewState = { nameRequests: [], overviewRequests: 0, dashboardRequests: 0 };

  server.use(
    http.get(apiUrl('/trainer/overview'), () => {
      state.overviewRequests += 1;
      return answer(fixture.overview, (body) => HttpResponse.json(body));
    }),
    http.get(apiUrl('/trainer/clients'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      if (params.get('pageSize') === '1') {
        if (fixture.counts === 'error') return problem(500, 'COUNTS_FAILED');
        return HttpResponse.json({
          clients: [],
          totalCount: fixture.tabCounts.all ?? 0,
          page: 1,
          pageSize: 1,
          tabCounts: fixture.tabCounts,
          filterCounts: fixture.filterCounts,
          planCounts: {},
        });
      }
      const kind = nameKindOf(params);
      if (kind === null) return problem(500, 'UNEXPECTED_CLIENTS_QUERY');
      state.nameRequests.push(kind);
      return answer(fixture.names[kind] ?? [], (clients) =>
        HttpResponse.json({
          clients,
          totalCount: clients.length,
          page: 1,
          pageSize: 3,
          tabCounts: fixture.tabCounts,
          filterCounts: fixture.filterCounts,
          planCounts: {},
        }),
      );
    }),
    http.get(apiUrl('/trainer/clients/pending'), () => answer(fixture.pending, (rows) => HttpResponse.json({ rows }))),
    http.get(apiUrl('/trainer/dashboard-summary'), () => {
      state.dashboardRequests += 1;
      return answer(fixture.dashboard, (body) => HttpResponse.json(body));
    }),
    http.get(apiUrl('/users/me/subscription'), () => answer(fixture.subscription, (body) => HttpResponse.json(body))),
    // Read by the invite drawer once it opens.
    http.get(apiUrl('/payments/packages'), () => HttpResponse.json({ items: [] })),
    http.get(apiUrl('/payments/discounts'), () => HttpResponse.json({ items: [] })),
    http.get(apiUrl('/trainer/questionnaires'), () => HttpResponse.json({ questionnaires: [] })),
    http.get(apiUrl('/users/me/roles'), () =>
      HttpResponse.json({ roles: fixture.coachRoles.map((role) => ({ role, clientCount: 0, sharedWithOtherRoleCount: 0 })) }),
    ),
  );
  return state;
}

/** Mounts the page on `/overview` as a coach, with stand-ins for every page it links to. */
export function renderCoachOverview(language: 'cs' | 'en' | 'de' = 'en', roles: string[] = ['Trainer', 'Nutritionist']) {
  return renderWithProviders(
    [
      { path: '/overview', element: <CoachOverviewPage /> },
      { path: '*', element: <p data-testid="linked-page" /> },
    ],
    { initialEntries: ['/overview'], language, auth: { roles } },
  );
}
