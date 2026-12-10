/**
 * Fakes for the Exercises page tests: typed exercise and tag payloads, and the msw handlers for the roles lookup,
 * the exercise search and the food tags. Record what the page sends through the returned handles.
 */
import {
  ExerciseCategory,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
  type ExerciseSummary,
  type GetMyCoachRolesResponse,
  type GetFoodTagsResponse,
  type SearchExercisesResponse,
  type FoodTagDto,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export const TAG_COMPOUND: FoodTagDto = { tagId: 'a0000000-0000-4000-8000-000000000001', name: 'Compound', colorHex: '#3b82f6' };
export const TAG_REHAB: FoodTagDto = { tagId: 'a0000000-0000-4000-8000-000000000002', name: 'Rehab', colorHex: '#10b981' };

export function exerciseSummary(overrides: Partial<ExerciseSummary> = {}): ExerciseSummary {
  return {
    exerciseId: 'e0000000-0000-4000-8000-000000000001',
    name: 'Barbell back squat',
    rawName: 'Barbell back squat',
    mainMuscles: [MuscleGroup.Quadriceps, MuscleGroup.Glutes],
    alsoWorkedMuscles: [MuscleGroup.Hamstrings],
    equipment: [ExerciseEquipment.Barbell],
    category: ExerciseCategory.Strength,
    visibility: ExerciseVisibility.System,
    isOwner: false,
    version: 1,
    tags: [],
    ...overrides,
  };
}

/** A picture-only exercise: a thumbnail, no video. */
export const SQUAT = exerciseSummary({ thumbnailUrl: 'https://storage.test/blob/squat.jpg' });
export const BENCH = exerciseSummary({
  exerciseId: 'e0000000-0000-4000-8000-000000000002',
  name: 'Bench press',
  rawName: 'Bench press',
  mainMuscles: [MuscleGroup.Chest],
  alsoWorkedMuscles: [MuscleGroup.Triceps],
  equipment: [ExerciseEquipment.Barbell, ExerciseEquipment.Bench],
  visibility: ExerciseVisibility.Mine,
  isOwner: true,
  tags: [TAG_COMPOUND],
  videoUrl: 'https://www.youtube.com/watch?v=abc123',
});

interface Options {
  exercises?: ExerciseSummary[];
  /** The total across all pages; defaults to the number of exercises. */
  totalCount?: number;
  tags?: FoodTagDto[];
  /** The caller's active coach roles (what GET /users/me/roles answers). */
  coachRoles?: string[];
  /** Answers each search request in turn; defaults to the payload above. */
  searchResponder?: (call: number) => Response | undefined;
}

export interface ExercisesApi {
  /** The URL of every search request, in order. */
  searches: URL[];
  /** How many times the tags were requested. */
  tagRequests: () => number;
}

/** Serves the exercises page's requests and records them. */
export function serveExercisesApi({
  exercises = [SQUAT, BENCH],
  totalCount = exercises.length,
  tags = [TAG_COMPOUND, TAG_REHAB],
  coachRoles = ['Trainer'],
  searchResponder,
}: Options = {}): ExercisesApi {
  const searches: URL[] = [];
  let tagRequests = 0;
  const roles: GetMyCoachRolesResponse = {
    roles: coachRoles.map((role) => ({ role, clientCount: 0, sharedWithOtherRoleCount: 0 })),
  };
  server.use(
    http.get(apiUrl('/users/me/roles'), () => HttpResponse.json(roles)),
    http.get(apiUrl('/exercises/search'), ({ request }) => {
      searches.push(new URL(request.url));
      const custom = searchResponder?.(searches.length);
      if (custom) {
        return custom;
      }
      const body: SearchExercisesResponse = { exercises, totalCount, page: 1, pageSize: 20 };
      return HttpResponse.json(body, { headers: { 'X-Total-Count': String(totalCount) } });
    }),
    http.get(apiUrl('/trainer/food-tags'), () => {
      tagRequests += 1;
      const body: GetFoodTagsResponse = { tags };
      return HttpResponse.json(body);
    }),
  );
  return { searches, tagRequests: () => tagRequests };
}
