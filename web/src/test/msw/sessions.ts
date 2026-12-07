/**
 * msw handlers for the session writes: create, copy and delete. They record what the page sends, so a test can
 * assert the request body and the `?version=N` of a delete.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  WorkoutFormat,
  type CreateSessionTemplateRequest,
  type SessionTemplateDetailResponse,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export function sessionDetail(overrides: Partial<SessionTemplateDetailResponse> = {}): SessionTemplateDetailResponse {
  return {
    templateId: 'c0000000-0000-4000-8000-000000000009',
    name: 'Full body D',
    difficulty: ExerciseDifficulty.Beginner,
    format: WorkoutFormat.Standard,
    workouts: [],
    standaloneExercises: [],
    allExercises: [],
    visibility: LibraryVisibility.Private,
    isOwnedByCurrentUser: true,
    dateCreated: '2026-12-07T09:00:00Z',
    version: 1,
    ...overrides,
  };
}

export interface CreateSessionApi {
  /** The body of every create request, in order. */
  bodies: CreateSessionTemplateRequest[];
}

/** Serves POST /training/session-templates; `responder` answers instead of the created session when it returns a response. */
export function serveCreateSession(
  created: SessionTemplateDetailResponse = sessionDetail(),
  responder?: (call: number) => Response | undefined,
): CreateSessionApi {
  const bodies: CreateSessionTemplateRequest[] = [];
  server.use(
    http.post(apiUrl('/training/session-templates'), async ({ request }) => {
      bodies.push((await request.json()) as CreateSessionTemplateRequest);
      return responder?.(bodies.length) ?? HttpResponse.json(created, { status: 201 });
    }),
  );
  return { bodies };
}

export interface CopySessionApi {
  /** The path of every copy request, in order. */
  paths: string[];
}

/** Serves POST /training/session-templates/:id/copy with a Private copy; `responder` can fail a call. */
export function serveCopySession(responder?: (call: number) => Response | undefined): CopySessionApi {
  const paths: string[] = [];
  server.use(
    http.post(apiUrl('/training/session-templates/:templateId/copy'), ({ request }) => {
      paths.push(new URL(request.url).pathname);
      return responder?.(paths.length) ?? HttpResponse.json(sessionDetail(), { status: 201 });
    }),
  );
  return { paths };
}

export interface DeleteSessionApi {
  /** The URL of every delete request, in order. */
  requests: URL[];
}

/** Serves DELETE /training/session-templates/:id; `responder` can fail a call, otherwise it answers 204. */
export function serveDeleteSession(responder?: (call: number) => Response | undefined): DeleteSessionApi {
  const requests: URL[] = [];
  server.use(
    http.delete(apiUrl('/training/session-templates/:templateId'), ({ request }) => {
      requests.push(new URL(request.url));
      return responder?.(requests.length) ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return { requests };
}
