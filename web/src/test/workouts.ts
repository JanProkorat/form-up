/**
 * Fakes for the Workouts page tests: typed workout list items and the msw handlers for the workout list and the
 * training tags. Record what the page sends through the returned handle.
 */
import {
  ExerciseEquipment,
  LibraryVisibility,
  MuscleGroup,
  WorkoutFormat,
  WorkoutOwnerTab,
  type GetTrainingTagsResponse,
  type ListWorkoutTemplatesResponse,
  type ReplaceWorkoutTrainingTagsRequest,
  type ReplaceWorkoutTrainingTagsResponse,
  type TrainingTagDto,
  type WorkoutTemplateListItem,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import { serveExercisesApi } from '@/test/exercises';
import { serveUpdateWorkout, serveWorkoutDetail, type UpdateWorkoutApi } from '@/test/msw/workouts';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export const TAG_HYPERTROPHY: TrainingTagDto = { id: 'a0000000-0000-4000-8000-000000000011', name: 'Hypertrophy' };
export const TAG_FINISHER: TrainingTagDto = { id: 'a0000000-0000-4000-8000-000000000012', name: 'Finisher' };

export function workoutItem(overrides: Partial<WorkoutTemplateListItem> = {}): WorkoutTemplateListItem {
  return {
    templateId: 'b0000000-0000-4000-8000-000000000001',
    name: 'Upper push A',
    format: WorkoutFormat.Standard,
    exerciseCount: 4,
    totalSetCount: 14,
    bodyParts: [MuscleGroup.Chest, MuscleGroup.Shoulders],
    equipment: [ExerciseEquipment.Barbell],
    tags: [TAG_HYPERTROPHY],
    visibility: LibraryVisibility.Private,
    isOwn: true,
    version: 3,
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

/** The caller's own Standard workout. */
export const OWN_PUSH = workoutItem();

/** Another trainer's public AMRAP: read-only for the caller. */
export const OTHER_AMRAP = workoutItem({
  templateId: 'b0000000-0000-4000-8000-000000000002',
  name: 'Conditioning',
  format: WorkoutFormat.AMRAP,
  formatConfig: { timeCapSeconds: 720 },
  exerciseCount: 3,
  totalSetCount: 0,
  bodyParts: [MuscleGroup.Glutes],
  tags: [],
  visibility: LibraryVisibility.Public,
  isOwn: false,
  ownerName: 'Pat Example',
  version: 1,
});

/** The totals a tab answers with when a test does not set them. */
const DEFAULT_TOTALS: Record<WorkoutOwnerTab, number> = {
  [WorkoutOwnerTab.All]: 36,
  [WorkoutOwnerTab.Mine]: 24,
  [WorkoutOwnerTab.Public]: 12,
};

interface Options {
  items?: WorkoutTemplateListItem[];
  /** The `totalCount` each owner tab answers with. */
  totals?: Partial<Record<WorkoutOwnerTab, number>>;
  tags?: TrainingTagDto[];
  /** Answers each request in turn (1-based); return undefined to fall through to the payload above. */
  listResponder?: (call: number, url: URL) => Response | undefined;
}

export interface WorkoutsApi {
  /** The URL of every list request, in order (the page's own list and the one-row tab counts alike). */
  requests: URL[];
  /** The requests that fetch a page of the list, not a tab count. */
  listRequests: () => URL[];
}

/** Serves the Workouts page's requests and records them. */
export function serveWorkoutsApi({
  items = [OWN_PUSH, OTHER_AMRAP],
  totals = {},
  tags = [TAG_HYPERTROPHY, TAG_FINISHER],
  listResponder,
}: Options = {}): WorkoutsApi {
  const requests: URL[] = [];
  const totalFor = (owner: string | null): number => {
    const tab = Object.values(WorkoutOwnerTab).find((value) => value === owner) ?? WorkoutOwnerTab.All;
    return totals[tab] ?? DEFAULT_TOTALS[tab];
  };
  server.use(
    http.get(apiUrl('/training/workout-templates'), ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const custom = listResponder?.(requests.length, url);
      if (custom) {
        return custom;
      }
      const pageSize = Number(url.searchParams.get('pageSize'));
      const body: ListWorkoutTemplatesResponse = {
        items: items.slice(0, pageSize),
        totalCount: totalFor(url.searchParams.get('owner')),
        page: Number(url.searchParams.get('page')),
        pageSize,
      };
      return HttpResponse.json(body);
    }),
    http.get(apiUrl('/trainer/training-tags'), () => {
      const body: GetTrainingTagsResponse = { tags };
      return HttpResponse.json(body);
    }),
  );
  return {
    requests,
    // The tab counts are one-row requests; the list asks for a full page.
    listRequests: () => requests.filter((url) => url.searchParams.get('pageSize') !== '1'),
  };
}

export interface WorkoutEditorApi {
  updates: UpdateWorkoutApi;
  /** The tag ids of every tag-replace request, in order. */
  tagRequests: string[][];
}

interface EditorOptions {
  /** The caller's tags on the workout before the test starts. */
  tags?: TrainingTagDto[];
  /** Fails or answers a save; see `serveUpdateWorkout`. */
  updateResponder?: (call: number) => Response | undefined;
}

/**
 * Serves everything the workout editor page asks for: the workout (with the caller's tags on it), the tag catalogue,
 * the exercise library, the update and the tag replace. The workout list is not served: the editor must not ask for it.
 * Record what the page sends through the returned handle.
 */
export function serveWorkoutEditorApi(
  detail: WorkoutTemplateResponse,
  { tags = [], updateResponder }: EditorOptions = {},
): WorkoutEditorApi {
  const catalogue = [TAG_HYPERTROPHY, TAG_FINISHER];
  const tagRequests: string[][] = [];
  serveWorkoutDetail({ ...detail, tags: detail.tags ?? tags });
  // The exercise library serves its own tag list, so it goes first and the workout's catalogue wins.
  serveExercisesApi();
  server.use(
    http.get(apiUrl('/trainer/training-tags'), () => {
      const body: GetTrainingTagsResponse = { tags: catalogue };
      return HttpResponse.json(body);
    }),
  );
  const updates = serveUpdateWorkout(detail, updateResponder);
  server.use(
    http.put(apiUrl('/trainer/workout-templates/:workoutId/tags'), async ({ request, params }) => {
      const { tagIds } = (await request.json()) as ReplaceWorkoutTrainingTagsRequest;
      tagRequests.push(tagIds);
      const body: ReplaceWorkoutTrainingTagsResponse = {
        workoutId: String(params.workoutId),
        tags: catalogue.filter((tag) => tag.id !== undefined && tagIds.includes(tag.id)),
      };
      return HttpResponse.json(body);
    }),
  );
  return { updates, tagRequests };
}
