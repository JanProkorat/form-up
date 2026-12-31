/**
 * Fakes for the training template editor page tests: a typed template detail, the handlers for the detail, the update
 * and the library lists in its side panel. Record what the page sends through the returned handle.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  MovementType,
  MuscleGroup,
  TrainingTemplateGoal,
  SetType,
  type SessionExercise,
  type TrainingPlanTemplateDetailDto,
  type TrainingSession,
  type TrainingTemplateWeek,
  type UpdateTrainingPlanTemplateRequest,
} from '@/api/generated';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { serveSessionsApi } from '@/test/sessions';
import { serveTrainingTemplatesApi } from '@/test/trainingTemplates';
import { serveWorkoutsApi } from '@/test/workouts';

export const TEMPLATE_ID = 'd0000000-0000-4000-8000-0000000000e1';

/** A one-set exercise that takes 60 s: 45 s of work and 15 s of rest. */
export function exercise(name: string, order: number): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    order,
    restSeconds: 15,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, weightKg: 60 }],
  };
}

/** A session of `workouts` one-exercise workouts, so it takes that many minutes. */
export function session(sessionId: string, name: string, order: number, workouts = 1, overrides: Partial<TrainingSession> = {}): TrainingSession {
  return {
    sessionId,
    name,
    order,
    workouts: Array.from({ length: workouts }, (_, index) => ({
      workoutId: `${sessionId}-w${index}`,
      order: index + 1,
      name: `Block ${index + 1}`,
      exercises: [exercise(`${name} ${index}`, 1)],
    })),
    standaloneExercises: [],
    allExercises: [],
    ...overrides,
  };
}

function week(weekNumber: number, byDay: Partial<Record<number, TrainingSession[]>>): TrainingTemplateWeek {
  return {
    weekNumber,
    days: Array.from({ length: 7 }, (_, index) => ({ dayOfWeek: index + 1, sessions: byDay[index + 1] ?? [] })),
  };
}

/** Two weeks trained Monday, Wednesday and Friday; week 1 has a two-session Monday (3 min in all, 5 with Friday). */
export function templateDetail(overrides: Partial<TrainingPlanTemplateDetailDto> = {}): TrainingPlanTemplateDetailDto {
  return {
    templateId: TEMPLATE_ID,
    name: 'Strength base — 8 weeks',
    description: 'Heavy lifts early in the week',
    goal: TrainingTemplateGoal.Performance,
    difficulty: ExerciseDifficulty.Intermediate,
    trainingDays: [1, 3, 5],
    weeks: [
      week(1, { 1: [session('s-full', 'Full body C', 1, 2), session('s-mob', 'Mobility reset', 2, 1)], 5: [session('s-pull', 'Pull day', 1, 2)] }),
      week(2, { 1: [session('s-full2', 'Full body C', 1, 2)] }),
    ],
    weekCount: 2,
    visibility: LibraryVisibility.Private,
    usedByClientCount: 3,
    exerciseBodyParts: {
      'e-Full body C 0': [MuscleGroup.Quadriceps, MuscleGroup.Glutes],
      'e-Full body C 1': [MuscleGroup.Back],
      'e-Mobility reset 0': [],
      'e-Pull day 0': [MuscleGroup.Back, MuscleGroup.Biceps],
      'e-Pull day 1': [],
    },
    isOwnedByCurrentUser: true,
    version: 4,
    dateCreated: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export interface TemplateEditorApi {
  /** The body of every update request, in order. */
  updates: UpdateTrainingPlanTemplateRequest[];
  /** How many times the detail was fetched. */
  detailRequests: { count: number };
}

interface Options {
  /** Fails or answers a save; return undefined to fall through to the saved template. */
  updateResponder?: (call: number) => Response | undefined;
  /** Answers the detail request instead of the template. */
  detailResponder?: () => Response | undefined;
}

/** Serves the template, its update and everything the side panel's four lists ask for. */
export function serveTemplateEditorApi(detail: TrainingPlanTemplateDetailDto, { updateResponder, detailResponder }: Options = {}): TemplateEditorApi {
  const updates: UpdateTrainingPlanTemplateRequest[] = [];
  const detailRequests = { count: 0 };
  serveSessionsApi();
  serveWorkoutsApi();
  serveExercisesApi();
  serveTrainingTemplatesApi();
  server.use(
    http.get(apiUrl('/training/plan-templates/:templateId'), () => {
      detailRequests.count += 1;
      return detailResponder?.() ?? HttpResponse.json(detail);
    }),
    http.put(apiUrl('/training/plan-templates/:templateId'), async ({ request }) => {
      const body = (await request.json()) as UpdateTrainingPlanTemplateRequest;
      updates.push(body);
      const failed = updateResponder?.(updates.length);
      if (failed) {
        return failed;
      }
      const saved: TrainingPlanTemplateDetailDto = {
        ...detail,
        name: body.name,
        weeks: body.weeks.map((w) => ({
          weekNumber: w.weekNumber,
          note: w.note,
          days: (w.days ?? []).map((d) => ({
            dayOfWeek: d.dayOfWeek,
            note: d.note,
            sessions: (d.sessions ?? []).map((s) => ({
              sessionId: s.sessionId,
              name: s.name,
              order: s.order,
              workouts: s.workouts,
              standaloneExercises: s.standaloneExercises,
            })),
          })),
        })),
        weekCount: body.weeks.length,
        version: (body.version ?? 0) + 1,
      };
      return HttpResponse.json(saved);
    }),
  );
  return { updates, detailRequests };
}

/** A coded problem the way the template endpoints answer: the code sits at the top-level `errorCode`. */
export function templateProblem(status: number, errorCode: string): Response {
  return HttpResponse.json(
    { status, title: 'Problem', errorCode },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}
