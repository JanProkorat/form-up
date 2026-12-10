/**
 * Fakes for the exercise drawer tests: a typed exercise detail and the msw handlers for every request the drawer
 * can make (detail, create, update, delete, upload-url, the blob PUT, food tags). Each handle records what
 * was sent; a responder lets one test answer a call with an error.
 */
import {
  ExerciseCategory,
  ExerciseDifficulty,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
  type CreateExerciseRequest,
  type CreateFoodTagRequest,
  type ExerciseDetail,
  type ExerciseSummary,
  type GenerateUploadUrlRequest,
  type GenerateUploadUrlResponse,
  type GetMyCoachRolesResponse,
  type GetFoodTagsResponse,
  type ReplaceExerciseTrainingTagsRequest,
  type ReplaceExerciseTrainingTagsResponse,
  type FoodTagDto,
  type UpdateExerciseRequest,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export const TAG_COMPOUND: FoodTagDto = { tagId: 'a0000000-0000-4000-8000-000000000001', name: 'Compound', colorHex: '#3b82f6' };
export const TAG_REHAB: FoodTagDto = { tagId: 'a0000000-0000-4000-8000-000000000002', name: 'Rehab', colorHex: '#10b981' };
export const NEW_EXERCISE_ID = 'e0000000-0000-4000-8000-0000000000ff';
export const OWN_EXERCISE_ID = 'e0000000-0000-4000-8000-000000000002';

/** An own, Mine exercise at version 3 with video, steps and one tag; override to make it System or Shared. */
export function exerciseDetail(overrides: Partial<ExerciseDetail> = {}): ExerciseDetail {
  return {
    exerciseId: OWN_EXERCISE_ID,
    name: 'Bench press',
    rawName: 'Bench press',
    nameEn: 'Bench press EN',
    description: 'Keep the shoulder blades pinched.',
    mainMuscles: [MuscleGroup.Chest],
    alsoWorkedMuscles: [MuscleGroup.Triceps],
    equipment: [ExerciseEquipment.Barbell, ExerciseEquipment.Bench],
    category: ExerciseCategory.Strength,
    difficulty: ExerciseDifficulty.Intermediate,
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    instructionSteps: ['Lie back on the bench.', 'Press the bar up.'],
    visibility: ExerciseVisibility.Mine,
    isOwner: true,
    version: 3,
    tags: [TAG_COMPOUND],
    ...overrides,
  };
}

/** What the update and create responses carry (no video URL). */
function summaryOf(detail: ExerciseDetail, overrides: Partial<ExerciseSummary>): ExerciseSummary {
  return {
    exerciseId: detail.exerciseId,
    name: detail.name,
    rawName: detail.rawName,
    mainMuscles: detail.mainMuscles,
    alsoWorkedMuscles: detail.alsoWorkedMuscles,
    equipment: detail.equipment,
    category: detail.category,
    visibility: detail.visibility,
    isOwner: detail.isOwner,
    version: detail.version,
    tags: detail.tags,
    ...overrides,
  };
}

/**
 * The 409 a private switch gets while the caller's own Public workouts or sessions use the exercise; `workouts` may be
 * left out or broken to test the fallback.
 */
export function exerciseUsedInPublicWorkout(workouts?: unknown, sessions?: unknown): Response {
  return HttpResponse.json(
    {
      status: 409,
      title: 'Problem',
      errorCode: 'EXERCISE_USED_IN_PUBLIC_WORKOUT',
      publicWorkouts: workouts,
      publicSessions: sessions,
      resolutions: ['MakeWorkoutsPrivate', 'RemoveFromWorkouts'],
    },
    { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/**
 * The 409 a delete gets while the caller's own workouts or sessions use the exercise; `workouts` may be left out or
 * broken to test the fallback.
 */
export function exerciseUsedInWorkouts(workouts?: unknown, sessions?: unknown): Response {
  return HttpResponse.json(
    {
      status: 409,
      title: 'Problem',
      errorCode: 'EXERCISE_USED_IN_WORKOUTS',
      workouts,
      sessions,
      resolutions: ['MakeWorkoutsPrivate', 'RemoveFromWorkouts'],
    },
    { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

interface Options {
  /** The exercise GET /exercises/{id} answers; omit for a new-exercise test. */
  detail?: ExerciseDetail;
  tags?: FoodTagDto[];
  coachRoles?: string[];
  /** Each responder may return a Response to replace the default answer; `call` counts from 1. */
  createResponder?: (call: number) => Response | undefined;
  updateResponder?: (call: number) => Response | undefined;
  deleteResponder?: (call: number) => Response | undefined;
  uploadUrlResponder?: (call: number) => Response | undefined;
  tagsPutResponder?: (call: number) => Response | undefined;
  tagCreateResponder?: (call: number) => Response | undefined;
}

export interface ExerciseDrawerApi {
  detailRequests: () => number;
  creates: CreateExerciseRequest[];
  updates: { exerciseId: string; body: UpdateExerciseRequest }[];
  deletes: { exerciseId: string; version: string | null; body: string }[];
  /** The `publicWorkoutResolution` query value of each delete, null when absent. */
  deleteResolutions: (string | null)[];
  uploadUrls: { exerciseId: string; body: GenerateUploadUrlRequest }[];
  /** Every file PUT to the fake blob storage: its URL and content type. */
  blobPuts: { url: string; contentType: string | null }[];
  tagPuts: { exerciseId: string; body: ReplaceExerciseTrainingTagsRequest }[];
  tagCreates: CreateFoodTagRequest[];
  /** Order of the exercise-saving calls, to prove "create, then upload, then update". */
  calls: string[];
}

/** Serves the drawer's requests and records them. */
export function serveExerciseDrawerApi({
  detail,
  tags = [TAG_COMPOUND, TAG_REHAB],
  coachRoles = ['Trainer'],
  createResponder,
  updateResponder,
  deleteResponder,
  uploadUrlResponder,
  tagsPutResponder,
  tagCreateResponder,
}: Options = {}): ExerciseDrawerApi {
  let detailRequests = 0;
  let createCalls = 0;
  let updateCalls = 0;
  let deleteCalls = 0;
  let uploadCalls = 0;
  let tagPutCalls = 0;
  let tagCreateCalls = 0;
  const api: ExerciseDrawerApi = {
    detailRequests: () => detailRequests,
    creates: [],
    updates: [],
    deletes: [],
    deleteResolutions: [],
    uploadUrls: [],
    blobPuts: [],
    tagPuts: [],
    tagCreates: [],
    calls: [],
  };
  const roles: GetMyCoachRolesResponse = {
    roles: coachRoles.map((role) => ({ role, clientCount: 0, sharedWithOtherRoleCount: 0 })),
  };

  server.use(
    http.get(apiUrl('/users/me/roles'), () => HttpResponse.json(roles)),
    http.get(apiUrl('/trainer/food-tags'), () => {
      const body: GetFoodTagsResponse = { tags };
      return HttpResponse.json(body);
    }),
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) => {
      detailRequests += 1;
      if (!detail || params.exerciseId !== detail.exerciseId) {
        return new HttpResponse(null, { status: 404 });
      }
      return HttpResponse.json(detail);
    }),
    http.post(apiUrl('/exercises'), async ({ request }) => {
      createCalls += 1;
      api.creates.push((await request.json()) as CreateExerciseRequest);
      api.calls.push('create');
      const custom = createResponder?.(createCalls);
      if (custom) {
        return custom;
      }
      const created = exerciseDetail({ exerciseId: NEW_EXERCISE_ID, version: 1, tags: [] });
      return HttpResponse.json(summaryOf(created, {}), { status: 201 });
    }),
    http.put(apiUrl('/exercises/:exerciseId'), async ({ request, params }) => {
      updateCalls += 1;
      const body = (await request.json()) as UpdateExerciseRequest;
      api.updates.push({ exerciseId: String(params.exerciseId), body });
      api.calls.push('update');
      const custom = updateResponder?.(updateCalls);
      if (custom) {
        return custom;
      }
      const updated = exerciseDetail({ exerciseId: String(params.exerciseId), version: (body.version ?? 0) + 1 });
      return HttpResponse.json(summaryOf(updated, { thumbnailUrl: body.thumbnailUrl }));
    }),
    http.delete(apiUrl('/exercises/:exerciseId'), async ({ request, params }) => {
      deleteCalls += 1;
      api.deleteResolutions.push(new URL(request.url).searchParams.get('publicWorkoutResolution'));
      api.deletes.push({
        exerciseId: String(params.exerciseId),
        version: new URL(request.url).searchParams.get('version'),
        body: await request.text(),
      });
      return deleteResponder?.(deleteCalls) ?? new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl('/exercises/:exerciseId/upload-url'), async ({ request, params }) => {
      uploadCalls += 1;
      const exerciseId = String(params.exerciseId);
      api.uploadUrls.push({ exerciseId, body: (await request.json()) as GenerateUploadUrlRequest });
      api.calls.push('upload-url');
      const custom = uploadUrlResponder?.(uploadCalls);
      if (custom) {
        return custom;
      }
      const body: GenerateUploadUrlResponse = {
        uploadUrl: `https://storage.test/upload/${exerciseId}/file`,
        blobUrl: `https://storage.test/blob/${exerciseId}/file`,
      };
      return HttpResponse.json(body);
    }),
    http.put('https://storage.test/upload/:exerciseId/file', ({ request }) => {
      api.blobPuts.push({ url: request.url, contentType: request.headers.get('Content-Type') });
      api.calls.push('blob-put');
      return new HttpResponse(null, { status: 200 });
    }),
    http.put(apiUrl('/trainer/exercises/:exerciseId/tags'), async ({ request, params }) => {
      tagPutCalls += 1;
      const body = (await request.json()) as ReplaceExerciseTrainingTagsRequest;
      api.tagPuts.push({ exerciseId: String(params.exerciseId), body });
      api.calls.push('tags');
      const custom = tagsPutResponder?.(tagPutCalls);
      if (custom) {
        return custom;
      }
      const response: ReplaceExerciseTrainingTagsResponse = {
        exerciseId: String(params.exerciseId),
        tags: tags.filter((tag) => tag.tagId && body.tagIds.includes(tag.tagId)),
      };
      return HttpResponse.json(response);
    }),
    http.post(apiUrl('/trainer/food-tags'), async ({ request }) => {
      tagCreateCalls += 1;
      const body = (await request.json()) as CreateFoodTagRequest;
      api.tagCreates.push(body);
      const custom = tagCreateResponder?.(tagCreateCalls);
      if (custom) {
        return custom;
      }
      const created: FoodTagDto = {
        tagId: 'a0000000-0000-4000-8000-0000000000aa',
        name: body.name,
        colorHex: body.colorHex,
        description: body.description,
      };
      // The tag list the refetch returns now includes it.
      tags.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
  );
  return api;
}
