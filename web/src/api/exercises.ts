/**
 * Exercises API module. Wraps the NSwag-generated exercise endpoints; the types come from `@/api/generated`.
 */
import { apiClient } from '@/api/client';
import api from '@/lib/api';
import type {
  CreateExerciseRequest,
  ExerciseCategory,
  ExerciseDetail,
  ExerciseDifficulty,
  ExerciseEquipment,
  ExerciseSortDirection,
  ExerciseSortField,
  ExerciseSummary,
  ExerciseVisibility,
  FoodTagDto,
  GenerateUploadUrlResponse,
  GetCustomExercisesResponse,
  MuscleGroup,
  PublicWorkoutResolution,
  SaveWorkoutExerciseCopyResponse,
  UpdateExerciseRequest,
} from '@/api/generated';

export interface SearchExercisesParams {
  q?: string;
  /** Any-of lists, sent as repeated parameters; an empty or absent list is no filter. */
  /** Matches a muscle among the main or the also-worked ones. */
  bodyPart?: MuscleGroup[];
  equipment?: ExerciseEquipment[];
  category?: ExerciseCategory[];
  difficulty?: ExerciseDifficulty[];
  owner?: ExerciseVisibility[];
  /** The caller's own training-tag ids, any-of, at most 20. Sent as repeated `tagIds=` parameters. */
  tagIds: string[];
  /** Sorted on the server before paging. */
  sortBy: ExerciseSortField;
  sortDirection: ExerciseSortDirection;
  page: number;
  pageSize: number;
}

export interface SearchExercisesResult {
  exercises: ExerciseSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** Search exercises by text, body part, equipment, category, owner and training tags, with pagination. */
export async function searchExercises(params: SearchExercisesParams): Promise<SearchExercisesResult> {
  // Argument order follows the generated `searchExercisesEndpoint` signature (list params first, then the required scalars).
  const response = await apiClient.searchExercisesEndpoint(
    params.bodyPart ?? [],
    params.equipment ?? [],
    params.category ?? [],
    params.difficulty ?? [],
    params.owner ?? [],
    params.tagIds,
    params.sortBy,
    params.sortDirection,
    params.page,
    params.pageSize,
    params.q,
  );
  return {
    exercises: response.exercises ?? [],
    totalCount: response.totalCount ?? 0,
    page: response.page ?? params.page,
    pageSize: response.pageSize ?? params.pageSize,
  };
}

/** Get a single exercise by ID. */
export async function getExercise(exerciseId: string): Promise<ExerciseDetail> {
  return apiClient.getExerciseEndpoint(exerciseId);
}

/** Create a custom exercise (Trainer only). */
export async function createExercise(request: CreateExerciseRequest): Promise<ExerciseSummary> {
  return apiClient.createExerciseEndpoint(request);
}

/** Update a custom exercise (Trainer only). */
export async function updateExercise(exerciseId: string, request: UpdateExerciseRequest): Promise<ExerciseSummary> {
  return apiClient.updateExerciseEndpoint(exerciseId, request);
}

/** Delete a custom exercise (soft delete, Trainer only). Requires the last-seen version. */
export async function deleteExercise(
  exerciseId: string,
  version: number,
  publicWorkoutResolution?: PublicWorkoutResolution,
): Promise<void> {
  await apiClient.deleteExerciseEndpoint(exerciseId, version, publicWorkoutResolution);
}

/**
 * Mint a pre-signed upload URL for this exercise's video (mp4, webm, quicktime) or picture (jpeg, png, webp).
 * Saves nothing: PUT the file to `uploadUrl`, then send `blobUrl` in an update.
 */
export async function generateUploadUrl(exerciseId: string, contentType: string): Promise<GenerateUploadUrlResponse> {
  return apiClient.generateUploadUrlEndpoint(exerciseId, { contentType });
}

/**
 * Saves a workout's exercise copy as the caller's own exercise. The generated call sends no body and no JSON
 * content type, which the server answers with 415, so this goes through the parsing axios instance with `{}`.
 */
export async function saveWorkoutExerciseCopy(copyId: string): Promise<SaveWorkoutExerciseCopyResponse> {
  const { data } = await api.post<SaveWorkoutExerciseCopyResponse>(
    `/exercises/workout-copies/${encodeURIComponent(copyId)}/save`,
    {},
  );
  return data;
}

/** Get custom exercises for the authenticated trainer. */
export async function getCustomExercises(page: number, pageSize: number): Promise<GetCustomExercisesResponse> {
  return apiClient.getCustomExercisesEndpoint(page, pageSize);
}

/** Replace the caller's whole tag set on an exercise (at most 20); an empty list clears it. */
export async function replaceExerciseTags(exerciseId: string, tagIds: string[]): Promise<FoodTagDto[]> {
  const response = await apiClient.replaceExerciseTrainingTagsEndpoint(exerciseId, { tagIds });
  return response.tags ?? [];
}
