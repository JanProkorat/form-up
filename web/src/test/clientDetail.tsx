/**
 * Shared harness for the client-detail tests: renders the real ClientDetailPage on its route and serves
 * the requests the page makes from one mutable `ClientDetailState`. A test changes the state (or adds its own
 * `server.use(...)` handler, which wins over these) and then asserts on what the coach sees.
 * Payloads are typed with the generated API types, so a changed contract breaks the typecheck.
 */
import { Outlet } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import type {
  ClientPlanItem,
  GetClientDashboardResponse,
  GetClientCheckInHistoryResponse,
  GetClientVerdictResponse,
  GetClientFormsResponse,
  GetTrainerClientPhotosResponse,
  GetMeasurementsResponse,
  GetMySubscriptionResponse,
  GetPlanResponse,
  GetTrainingPlanResponse,
  ListClientPlansResponse,
  SubscriptionFeaturesDto,
} from '@/api/generated';
import { RealtimeContext } from '@/hooks/useSignalR';
import { Toaster } from '@/components/ui/toast';
import ClientDetailPage from '@/pages/ClientDetailPage';
import { useToastStore } from '@/stores/toast';
import { createFakeRealtime } from '@/test/adminCoach';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

export const CLIENT_ID = '11111111-1111-1111-1111-111111111111';
export const CLIENT_USER_ID = '22222222-2222-2222-2222-222222222222';
export const COACH_USER_ID = '33333333-3333-3333-3333-333333333333';

export interface ClientDetailState {
  dashboard: GetClientDashboardResponse;
  plans: ClientPlanItem[];
  measurements: GetMeasurementsResponse;
}

/** A nutritionist-only link to the client (the seeded QA link in the E2E harness). */
export function clientDashboard(overrides: GetClientDashboardResponse = {}): GetClientDashboardResponse {
  return {
    clientPublicId: CLIENT_ID,
    clientUserId: CLIENT_USER_ID,
    firstName: 'QA',
    lastName: 'Client',
    isActive: true,
    canViewNutritionPlans: true,
    canViewTrainingPlans: false,
    ...overrides,
  };
}

export function newClientDetailState(overrides: Partial<ClientDetailState> = {}): ClientDetailState {
  return {
    dashboard: clientDashboard(),
    plans: [],
    measurements: { items: [], totalCount: 0, page: 1, pageSize: 50 },
    ...overrides,
  };
}

/** A plan as GET /nutrition/plans/{id} returns it; `weeks` and `mealLogs` are the parts tests care about. */
export function nutritionPlan(planId: string, overrides: GetPlanResponse = {}): GetPlanResponse {
  return {
    planId,
    clientId: CLIENT_ID,
    nutritionistId: COACH_USER_ID,
    name: 'Plan',
    status: 'Active',
    globalSettings: {},
    weeks: [],
    version: 1,
    dateCreated: '2026-01-01T00:00:00Z',
    mealLogs: [],
    supplements: [],
    ...overrides,
  };
}

/** Answers GET /nutrition/plans/{planId}; `plan` is read per request, so a test can swap it. */
export function servePlan(planId: string, plan: () => GetPlanResponse | number): void {
  server.use(
    http.get(apiUrl(`/nutrition/plans/${planId}`), () => {
      const result = plan();
      return typeof result === 'number'
        ? HttpResponse.json({ status: result }, { status: result, headers: { 'Content-Type': 'application/problem+json' } })
        : HttpResponse.json(result);
    }),
  );
}

/** Lists a plan and serves its detail (the two requests the tab makes for an Active or Draft plan). */
export function addPlan(state: ClientDetailState, item: ClientPlanItem, detail?: () => GetPlanResponse | number): void {
  state.plans = [...state.plans, { planType: 'Nutrition', ...item }];
  if (item.planId && detail) {
    servePlan(item.planId, detail);
  }
}

/** Entitlements of the coach's subscription; the app treats a feature left out as on the plan, so set `false` to lock one. */
export type CoachFeatures = SubscriptionFeaturesDto;

const noForms: GetClientFormsResponse = {};
const noPhotos: GetTrainerClientPhotosResponse = { photos: [] };
const noCheckIns: GetClientCheckInHistoryResponse = { weeks: [], answeredCount: 0, totalCount: 0 };
const noVerdict: GetClientVerdictResponse = {};

/**
 * Serves the page's own requests from `state`; everything else is declared by the test.
 * `features` are the subscription's entitlements; the default `{}` locks nothing.
 */
export function serveClientDetail(state: ClientDetailState, features: CoachFeatures = {}): void {
  const subscription: GetMySubscriptionResponse = { features };
  server.use(
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}`), () => HttpResponse.json(state.dashboard)),
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/plans`), () => {
      const body: ListClientPlansResponse = {
        plans: state.plans,
        canViewNutritionPlans: state.dashboard.canViewNutritionPlans,
        canViewTrainingPlans: state.dashboard.canViewTrainingPlans,
      };
      return HttpResponse.json(body);
    }),
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/measurements`), () => HttpResponse.json(state.measurements)),
    http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json(subscription)),
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/forms`), () => HttpResponse.json(noForms)),
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/photos`), () => HttpResponse.json(noPhotos)),
    http.get(apiUrl(`/trainer/clients/${CLIENT_USER_ID}/weekly-check-ins/history`), () => HttpResponse.json(noCheckIns)),
    // The trainer overview asks for the on-track verdict.
    http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/verdict`), () => HttpResponse.json(noVerdict)),
  );
}

/** Mounts ClientDetailPage on the Nutrition tab; the plan editor and template library are stand-ins. */
export function renderNutritionTab() {
  useToastStore.setState({ toasts: [] });
  const routes: RouteObject[] = [
    {
      element: (
        <>
          <Outlet />
          <Toaster />
        </>
      ),
      children: [
        { path: '/clients/:clientId/nutrition/plans/:planId', element: <div data-testid="plan-editor" /> },
        { path: '/clients/:clientId/*', element: <ClientDetailPage /> },
        { path: '/plan-templates', element: <div data-testid="template-library" /> },
      ],
    },
  ];
  return renderWithProviders(routes, {
    initialEntries: [`/clients/${CLIENT_ID}/nutrition`],
    auth: { roles: ['Nutritionist'] },
  });
}

/** Mounts ClientDetailPage on the Forms tab; `search` is the query string, e.g. `?form=<id>`. */
export function renderFormsTab(search = '') {
  return renderWithProviders(
    [
      {
        element: (
          <>
            <Outlet />
            <Toaster />
          </>
        ),
        children: [
          { path: '/clients/:clientId/*', element: <ClientDetailPage /> },
          { path: '/plan', element: <div data-testid="plan-picker" /> },
        ],
      },
    ],
    { initialEntries: [`/clients/${CLIENT_ID}/forms${search}`], auth: { roles: ['Trainer'] } },
  );
}

/** Mounts ClientDetailPage on the Overview tab, signed in with `roles`. */
export function renderOverviewTab(roles: string[] = ['Nutritionist']) {
  return renderWithProviders([{ path: '/clients/:clientId/*', element: <ClientDetailPage /> }], {
    initialEntries: [`/clients/${CLIENT_ID}`],
    auth: { roles },
  });
}

/** A plan as GET /training/plans/{id} returns it; `weeks` and `sessionExecutions` are the parts tests care about. */
export function trainingPlan(planId: string, overrides: GetTrainingPlanResponse = {}): GetTrainingPlanResponse {
  return {
    planId,
    clientId: CLIENT_ID,
    name: 'Plan',
    status: 'Active',
    weeks: [],
    version: 1,
    dateCreated: '2026-01-01T00:00:00Z',
    sessionExecutions: [],
    ...overrides,
  };
}

/**
 * Lists a training plan and serves its detail. `detail` is read per request (a number answers that status); the
 * returned array grows by one per detail request.
 */
export function addTrainingPlan(
  state: ClientDetailState,
  item: ClientPlanItem,
  detail?: () => GetTrainingPlanResponse | number,
): string[] {
  state.plans = [...state.plans, { planType: 'Training', ...item }];
  const requests: string[] = [];
  if (item.planId && detail) {
    server.use(
      http.get(apiUrl(`/training/plans/${item.planId}`), () => {
        requests.push(item.planId ?? '');
        const result = detail();
        return typeof result === 'number'
          ? HttpResponse.json({ status: result }, { status: result, headers: { 'Content-Type': 'application/problem+json' } })
          : HttpResponse.json(result);
      }),
    );
  }
  return requests;
}

/**
 * Mounts ClientDetailPage on the Training tab; the plan editor and template library are stand-ins. `realtime` fires
 * the hub events the page subscribes to.
 */
export function renderTrainingTab() {
  useToastStore.setState({ toasts: [] });
  const realtime = createFakeRealtime();
  const routes: RouteObject[] = [
    {
      element: (
        <RealtimeContext.Provider value={realtime.api}>
          <Outlet />
          <Toaster />
        </RealtimeContext.Provider>
      ),
      children: [
        { path: '/clients/:clientId/training/:planId', element: <div data-testid="plan-editor" /> },
        { path: '/clients/:clientId/*', element: <ClientDetailPage /> },
        { path: '/training-templates', element: <div data-testid="template-library" /> },
      ],
    },
  ];
  const rendered = renderWithProviders(routes, {
    initialEntries: [`/clients/${CLIENT_ID}/training`],
    auth: { roles: ['Trainer'] },
  });
  return { ...rendered, realtime };
}
