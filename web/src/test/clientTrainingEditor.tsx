/**
 * Fakes for the client training plan editor page tests: a typed plan, the handlers for the plan, its update, the
 * client, the client's forms and the side panel's lists. Record what the page sends through the returned handle.
 */
import {
  ExerciseDifficulty,
  PrimaryGoal,
  SetType,
  WeekStatus,
  WorkoutFormat,
  type GetClientDashboardResponse,
  type GetClientFormsResponse,
  type GetTrainingPlanResponse,
  type OnboardingDataDto,
  type SessionExercise,
  type TrainingSession,
  type TrainingWeek,
  type UpdateTrainingPlanRequest,
} from '@/api/generated';
import ClientTrainingPlanEditorPage from '@/pages/ClientTrainingPlanEditorPage';
import { useToastStore } from '@/stores/toast';
import { CLIENT_ID, COACH_USER_ID, clientDashboard, newClientDetailState, serveClientDetail } from '@/test/clientDetail';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { serveSessionsApi } from '@/test/sessions';
import { serveTrainingTemplatesApi } from '@/test/trainingTemplates';
import { serveWorkoutsApi } from '@/test/workouts';

export const PLAN_ID = 'a1000000-0000-4000-8000-000000000001';

/** A Monday far enough ahead that the start date is never locked. */
export const START = '2030-01-07';

function planExercise(name: string, order: number, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    order,
    restSeconds: 60,
    supersetGroup: 1,
    slots: [1],
    goal: 'Leave two reps',
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8, weightKg: 40 }],
    ...overrides,
  };
}

/** A Monday session holding every plan-only field: a superset with slots, a goal and rep ranges. */
export function supersetSession(sessionId = 's-super'): TrainingSession {
  return {
    sessionId,
    name: 'Supersets',
    order: 1,
    notes: 'Warm up first',
    format: WorkoutFormat.Standard,
    sourceSessionTemplateId: 'b1000000-0000-4000-8000-000000000001',
    workouts: [
      {
        workoutId: `${sessionId}-w`,
        order: 1,
        name: 'Pair',
        notes: 'Back to back',
        exercises: [planExercise('Press', 1), planExercise('Row', 2)],
      },
    ],
    standaloneExercises: [planExercise('Curl', 2, { supersetGroup: undefined, slots: undefined, goal: undefined })],
  };
}

export function planWeek(
  weekNumber: number,
  byDay: Partial<Record<number, TrainingSession[]>> = {},
  overrides: Partial<TrainingWeek> = {},
): TrainingWeek {
  return {
    weekNumber,
    status: WeekStatus.Draft,
    days: Array.from({ length: 7 }, (_, index) => ({ dayOfWeek: index + 1, sessions: byDay[index + 1] ?? [] })),
    ...overrides,
  };
}

/** Two draft weeks trained Monday and Wednesday, with a session on Monday of week 1. */
export function trainingPlan(overrides: Partial<GetTrainingPlanResponse> = {}): GetTrainingPlanResponse {
  return {
    planId: PLAN_ID,
    clientId: CLIENT_ID,
    trainerId: COACH_USER_ID,
    name: 'Base block',
    description: 'Four days, heavy first',
    status: 'Draft',
    version: 7,
    dateCreated: '2029-12-01T10:00:00Z',
    startDate: START,
    goal: PrimaryGoal.GainMuscle,
    targetWeightKg: 72,
    difficulty: ExerciseDifficulty.Intermediate,
    trainingDays: [1, 3],
    weeks: [planWeek(1, { 1: [supersetSession()] }, { note: 'Ease in' }), planWeek(2)],
    ...overrides,
  };
}

/** A plan with no training days and no sessions. */
export const blankPlan = (overrides: Partial<GetTrainingPlanResponse> = {}) =>
  trainingPlan({ trainingDays: [], weeks: [planWeek(1)], ...overrides });

export interface TrainingEditorApi {
  /** The body of every update request, in order. */
  updates: UpdateTrainingPlanRequest[];
}

interface Options {
  plan?: GetTrainingPlanResponse;
  onboarding?: OnboardingDataDto;
  client?: GetClientDashboardResponse;
  forms?: GetClientFormsResponse;
  /** Fails or answers a save; return undefined to fall through to the saved plan. */
  updateResponder?: (call: number) => Response | undefined;
  planResponder?: () => Response | undefined;
}

export function serveTrainingEditorApi({
  plan = trainingPlan(),
  onboarding,
  client = {},
  forms,
  updateResponder,
  planResponder,
}: Options = {}): TrainingEditorApi {
  const updates: UpdateTrainingPlanRequest[] = [];
  serveClientDetail(newClientDetailState({ dashboard: clientDashboard({ firstName: 'Eva', lastName: 'Novak', onboarding, ...client }) }));
  serveSessionsApi();
  serveWorkoutsApi();
  serveExercisesApi();
  serveTrainingTemplatesApi();
  server.use(
    // The Day view and the block tags look up each exercise's muscles.
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) => (params.exerciseId === 'search' ? undefined : HttpResponse.json({}))),
    http.get(apiUrl(`/training/plans/${PLAN_ID}`), () => planResponder?.() ?? HttpResponse.json(plan)),
    http.put(apiUrl(`/training/plans/${PLAN_ID}`), async ({ request }) => {
      const body = (await request.json()) as UpdateTrainingPlanRequest;
      updates.push(body);
      const failed = updateResponder?.(updates.length);
      if (failed) {
        return failed;
      }
      const saved: GetTrainingPlanResponse = { ...plan, name: body.name, startDate: body.startDate, version: (body.version ?? 0) + 1 };
      return HttpResponse.json(saved);
    }),
  );
  if (forms) {
    server.use(http.get(apiUrl(`/trainer/clients/${CLIENT_ID}/forms`), () => HttpResponse.json(forms)));
  }
  return { updates };
}

/** A coded problem, the code at the top-level `errorCode`. */
export function planProblem(status: number, errorCode: string): Response {
  return HttpResponse.json(
    { status, title: 'Problem', errorCode },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

export function renderTrainingEditor() {
  useToastStore.setState({ toasts: [] });
  return renderWithProviders(
    [
      { path: '/clients/:clientId/training/:planId', element: <ClientTrainingPlanEditorPage /> },
      { path: '/clients/:clientId/training', element: <div data-testid="client-route" /> },
    ],
    { auth: { roles: ['Trainer'] }, initialEntries: [`/clients/${CLIENT_ID}/training/${PLAN_ID}`] },
  );
}
