/**
 * Workouts API module. Wraps the NSwag-generated workout-template endpoints; the types come from `@/api/generated`.
 */
import { apiClient } from '@/api/client';
import { postEmptyJson } from '@/api/empty-body';
import type {
  CreateWorkoutTemplateRequest,
  ExerciseEquipment,
  ListWorkoutTemplatesResponse,
  PublicSessionResolution,
  MuscleGroup,
  TrainingTagDto,
  UpdateWorkoutTemplateRequest,
  WorkoutFormat,
  WorkoutOwnerTab,
  WorkoutTemplateListItem,
  WorkoutTemplateResponse,
} from '@/api/generated';

export interface ListWorkoutsParams {
  owner: WorkoutOwnerTab;
  q?: string;
  format?: WorkoutFormat;
  /** Matches a workout with an exercise whose main muscles include it. */
  bodyPart?: MuscleGroup;
  equipment?: ExerciseEquipment;
  /** The caller's own training-tag ids, any-of. Sent as repeated `tagIds=` parameters. */
  tagIds: string[];
  page: number;
  pageSize: number;
}

export interface ListWorkoutsResult {
  items: WorkoutTemplateListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** One page of the workout library the caller can read, sorted by name on the server. */
export async function listWorkouts(params: ListWorkoutsParams): Promise<ListWorkoutsResult> {
  // Argument order follows the generated `listWorkoutTemplatesEndpoint` signature (required params first).
  const response: ListWorkoutTemplatesResponse = await apiClient.listWorkoutTemplatesEndpoint(
    params.page,
    params.pageSize,
    params.owner,
    params.format === undefined ? [] : [params.format],
    params.bodyPart === undefined ? [] : [params.bodyPart],
    params.equipment === undefined ? [] : [params.equipment],
    params.tagIds,
    params.q,
  );
  return {
    items: response.items ?? [],
    totalCount: response.totalCount ?? 0,
    page: response.page ?? params.page,
    pageSize: response.pageSize ?? params.pageSize,
  };
}

/** One workout template in full. */
export async function getWorkout(templateId: string): Promise<WorkoutTemplateResponse> {
  return apiClient.getWorkoutTemplateEndpoint(templateId);
}

/** Creates a workout template owned by the caller. */
export async function createWorkout(request: CreateWorkoutTemplateRequest): Promise<WorkoutTemplateResponse> {
  return apiClient.createWorkoutTemplateEndpoint(request);
}

/** Saves a workout template in full. The request carries the last-seen `version`; a stale one answers 409. */
export async function updateWorkout(templateId: string, request: UpdateWorkoutTemplateRequest): Promise<WorkoutTemplateResponse> {
  return apiClient.updateWorkoutTemplateEndpoint(templateId, request);
}

/** Replaces the caller's whole tag set on a workout (at most 20); an empty list clears it. Allowed on any readable workout. */
export async function replaceWorkoutTags(workoutId: string, tagIds: string[]): Promise<TrainingTagDto[]> {
  const response = await apiClient.replaceWorkoutTrainingTagsEndpoint(workoutId, { tagIds });
  return response.tags ?? [];
}

/** Clears a workout's attention notes. Bodyless by design, so it goes out with an explicit `{}` JSON body. */
export async function dismissWorkoutAttention(templateId: string): Promise<void> {
  await postEmptyJson(`/training/workout-templates/${encodeURIComponent(templateId)}/attention/dismiss`);
}

/**
 * Deletes one of the caller's own workouts. Needs the last-seen version, sent as `?version=N`. `resolution` answers the
 * sessions prompt and is needed only while own sessions link the workout.
 */
export async function deleteWorkout(templateId: string, version: number, resolution?: PublicSessionResolution): Promise<void> {
  await apiClient.deleteWorkoutTemplateEndpoint(templateId, version, resolution);
}
