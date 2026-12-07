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
  type UpdateSessionTemplateRequest,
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

/** Serves GET /training/session-templates/:id with one fixed session. */
export function serveSessionDetail(detail: SessionTemplateDetailResponse = sessionDetail()) {
  server.use(http.get(apiUrl('/training/session-templates/:templateId'), () => HttpResponse.json(detail)));
}

export interface UpdateSessionApi {
  /** The body of every update request, in order. */
  bodies: UpdateSessionTemplateRequest[];
}

/**
 * Serves PUT /training/session-templates/:id. `responder` can fail a call; otherwise the saved session is answered
 * with the sent blocks and links and the version one higher than the one sent.
 */
export function serveUpdateSession(
  base: SessionTemplateDetailResponse = sessionDetail(),
  responder?: (call: number) => Response | undefined,
): UpdateSessionApi {
  const bodies: UpdateSessionTemplateRequest[] = [];
  server.use(
    http.put(apiUrl('/training/session-templates/:templateId'), async ({ request }) => {
      const body = (await request.json()) as UpdateSessionTemplateRequest;
      bodies.push(body);
      const failed = responder?.(bodies.length);
      if (failed) {
        return failed;
      }
      const saved: SessionTemplateDetailResponse = {
        ...base,
        name: body.name,
        description: body.description,
        difficulty: body.difficulty,
        estimatedDurationMinutes: body.estimatedDurationMinutes,
        visibility: body.visibility,
        localizedNames: body.localizedNames,
        format: body.format,
        formatConfig: body.formatConfig,
        workouts: body.workouts,
        standaloneExercises: body.standaloneExercises,
        workoutSources: (body.workoutSources ?? []).map((link) => ({ ...link, sourceWorkoutName: 'Source', isChanged: false })),
        version: (body.version ?? 0) + 1,
      };
      return HttpResponse.json(saved);
    }),
  );
  return { bodies };
}

/** A 409 the way the update endpoint sends a coded conflict: the code sits at the top-level `errorCode`. */
export function sessionConflict(errorCode: string, extra: Record<string, unknown> = {}): Response {
  return HttpResponse.json(
    { status: 409, title: 'Conflict', errorCode, ...extra },
    { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

export interface DismissedSession {
  templateId: string;
  contentType: string | null;
  body: string;
}

/** Serves POST .../session-templates/:id/attention/dismiss and records what arrived; `responder` can fail a call, otherwise 204. */
export function serveDismissSessionAttention(responder?: (call: number) => Response | undefined): DismissedSession[] {
  const posts: DismissedSession[] = [];
  server.use(
    http.post(apiUrl('/training/session-templates/:templateId/attention/dismiss'), async ({ request, params }) => {
      posts.push({ templateId: String(params.templateId), contentType: request.headers.get('Content-Type'), body: await request.text() });
      return responder?.(posts.length) ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return posts;
}
