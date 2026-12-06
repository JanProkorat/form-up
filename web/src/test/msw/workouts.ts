/**
 * msw handlers for the workout writes and the single-workout read: create, delete and get. They record what the
 * page sends, so a test can assert the request body and the `?version=N` of a delete.
 */
import {
  LibraryVisibility,
  WorkoutFormat,
  type CreateWorkoutTemplateRequest,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export function workoutDetail(overrides: Partial<WorkoutTemplateResponse> = {}): WorkoutTemplateResponse {
  return {
    templateId: 'b0000000-0000-4000-8000-000000000009',
    name: 'Upper push B',
    defaultFormat: WorkoutFormat.Standard,
    defaultExercises: [],
    version: 1,
    createdAt: '2026-12-06T09:00:00Z',
    updatedAt: '2026-12-06T09:00:00Z',
    visibility: LibraryVisibility.Private,
    isOwn: true,
    ...overrides,
  };
}

/** Serves GET /training/workout-templates/:id with one fixed workout. */
export function serveWorkoutDetail(detail: WorkoutTemplateResponse = workoutDetail()) {
  server.use(http.get(apiUrl('/training/workout-templates/:templateId'), () => HttpResponse.json(detail)));
}

export interface CreateWorkoutApi {
  /** The body of every create request, in order. */
  bodies: CreateWorkoutTemplateRequest[];
}

/** Serves POST /training/workout-templates; `responder` answers instead of the created workout when it returns a response. */
export function serveCreateWorkout(
  created: WorkoutTemplateResponse = workoutDetail(),
  responder?: (call: number) => Response | undefined,
): CreateWorkoutApi {
  const bodies: CreateWorkoutTemplateRequest[] = [];
  server.use(
    http.post(apiUrl('/training/workout-templates'), async ({ request }) => {
      bodies.push((await request.json()) as CreateWorkoutTemplateRequest);
      return responder?.(bodies.length) ?? HttpResponse.json(created, { status: 201 });
    }),
  );
  return { bodies };
}

export interface DeleteWorkoutApi {
  /** The URL of every delete request, in order. */
  requests: URL[];
}

/** Serves DELETE /training/workout-templates/:id; `responder` can fail a call, otherwise it answers 204. */
export function serveDeleteWorkout(responder?: (call: number) => Response | undefined): DeleteWorkoutApi {
  const requests: URL[] = [];
  server.use(
    http.delete(apiUrl('/training/workout-templates/:templateId'), ({ request }) => {
      requests.push(new URL(request.url));
      return responder?.(requests.length) ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return { requests };
}
