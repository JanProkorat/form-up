/**
 * Workouts API module. Wraps the NSwag-generated workout-template endpoints; the types come from `@/api/generated`.
 */
import { apiClient } from '@/api/client';
import type {
  CreateWorkoutTemplateRequest,
  ExerciseEquipment,
  ListWorkoutTemplatesResponse,
  MuscleGroup,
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
    params.tagIds,
    params.q,
    params.format,
    params.bodyPart,
    params.equipment,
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

/** Deletes one of the caller's own workouts. Needs the last-seen version, sent as `?version=N`. */
export async function deleteWorkout(templateId: string, version: number): Promise<void> {
  await apiClient.deleteWorkoutTemplateEndpoint(templateId, version);
}
