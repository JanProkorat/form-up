/**
 * Fakes for the Sessions page tests: typed session list items and the msw handler for the session list. Record what
 * the page sends through the returned handle.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  MuscleGroup,
  WorkoutFormat,
  type ExerciseDetail,
  type SearchSessionTemplatesResponse,
  type SearchSessionTemplatesTabCounts,
  type SessionTemplateDetailResponse,
  type SessionTemplateSummaryDto,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { serveSessionDetail, serveUpdateSession, type UpdateSessionApi } from '@/test/msw/sessions';
import { serveWorkoutDetail } from '@/test/msw/workouts';
import { server } from '@/test/msw/server';
import { serveWorkoutsApi } from '@/test/workouts';

export function sessionItem(overrides: Partial<SessionTemplateSummaryDto> = {}): SessionTemplateSummaryDto {
  return {
    templateId: 'c0000000-0000-4000-8000-000000000001',
    name: 'Full body C',
    description: 'Strength, then an AMRAP finisher',
    difficulty: ExerciseDifficulty.Intermediate,
    computedDurationMinutes: 48,
    durationMinutes: 50,
    estimatedDurationMinutes: 50,
    blockCount: 3,
    standaloneExerciseCount: 1,
    exerciseCount: 9,
    formats: [
      { format: WorkoutFormat.Standard },
      { format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 720 } },
    ],
    bodyParts: [MuscleGroup.Quadriceps, MuscleGroup.Chest],
    usedInPlanCount: 3,
    visibility: LibraryVisibility.Private,
    isOwn: true,
    version: 3,
    dateCreated: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
    ...overrides,
  };
}

/** The caller's own session. */
export const OWN_FULL_BODY = sessionItem();

/** Another trainer's public session: read-only for the caller. */
export const OTHER_ENGINE = sessionItem({
  templateId: 'c0000000-0000-4000-8000-000000000002',
  name: 'Engine day',
  description: undefined,
  difficulty: ExerciseDifficulty.Advanced,
  durationMinutes: 35,
  blockCount: 1,
  exerciseCount: 4,
  formats: [{ format: WorkoutFormat.ForTime, formatConfig: { timeCapSeconds: 1200 } }],
  bodyParts: [MuscleGroup.Back],
  usedInPlanCount: 0,
  visibility: LibraryVisibility.Public,
  isOwn: false,
  ownerName: 'Pat Example',
  version: 1,
});

const DEFAULT_TAB_COUNTS: SearchSessionTemplatesTabCounts = { all: 24, mine: 15, public: 9 };

interface Options {
  items?: SessionTemplateSummaryDto[];
  totalCount?: number;
  tabCounts?: SearchSessionTemplatesTabCounts;
  /** Answers each request in turn (1-based); return undefined to fall through to the payload above. */
  listResponder?: (call: number, url: URL) => Response | undefined;
}

export interface SessionsApi {
  /** The URL of every list request, in order. */
  requests: URL[];
}

/** Serves the Sessions page's list request and records it. */
export function serveSessionsApi({
  items = [OWN_FULL_BODY, OTHER_ENGINE],
  totalCount = 24,
  tabCounts = DEFAULT_TAB_COUNTS,
  listResponder,
}: Options = {}): SessionsApi {
  const requests: URL[] = [];
  server.use(
    http.get(apiUrl('/training/session-templates'), ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const custom = listResponder?.(requests.length, url);
      if (custom) {
        return custom;
      }
      const body: SearchSessionTemplatesResponse = {
        templates: items,
        totalCount,
        tabCounts,
        page: Number(url.searchParams.get('page')),
        pageSize: Number(url.searchParams.get('pageSize')),
      };
      return HttpResponse.json(body);
    }),
  );
  return { requests };
}

export interface SessionEditorApi {
  updates: UpdateSessionApi;
}

interface EditorOptions {
  /** The full detail the library answers with when a workout is added as a block. */
  libraryWorkout?: WorkoutTemplateResponse;
  /** Fails or answers a save; see `serveUpdateSession`. */
  updateResponder?: (call: number) => Response | undefined;
  /** The muscles the exercise detail answers with, by exercise id; an exercise not listed works none. */
  exerciseMuscles?: Record<string, { main: MuscleGroup[]; also?: MuscleGroup[] }>;
}

/**
 * Serves everything the session editor page asks for: the session, the workout and exercise libraries of its side
 * panel, the full detail of the library workout a test adds, and the update. Record what the page sends through the
 * returned handle.
 */
export function serveSessionEditorApi(
  detail: SessionTemplateDetailResponse,
  { libraryWorkout, updateResponder, exerciseMuscles = {} }: EditorOptions = {},
): SessionEditorApi {
  serveSessionDetail(detail);
  serveWorkoutsApi();
  serveExercisesApi();
  server.use(
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) => {
      const id = String(params.exerciseId);
      const muscles = exerciseMuscles[id];
      const body: ExerciseDetail = {
        exerciseId: id,
        name: id,
        rawName: id,
        mainMuscles: muscles?.main ?? [],
        alsoWorkedMuscles: muscles?.also ?? [],
      };
      return HttpResponse.json(body);
    }),
  );
  if (libraryWorkout) {
    serveWorkoutDetail(libraryWorkout);
  }
  return { updates: serveUpdateSession(detail, updateResponder) };
}
