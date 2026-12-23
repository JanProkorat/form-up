import type { CopyTrainingPlanRequest, CopyTrainingPlanResponse } from '@/api/generated';
import api from '@/lib/api';
import type {
  RawTrainingPlanDetail,
  GetTrainingPlansResponse,
  CreateTrainingPlanRequest,
  ExerciseProgressResponse,
} from './training-plan-types';

/** Fetch paginated list of training plans. */
export async function getTrainingPlans(params: {
  clientId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<GetTrainingPlansResponse> {
  const { data } = await api.get<GetTrainingPlansResponse>('/training/plans', { params });
  return data;
}

/** Get a single training plan by ID. */
export async function getTrainingPlan(planId: string): Promise<RawTrainingPlanDetail> {
  const { data } = await api.get<RawTrainingPlanDetail>(`/training/plans/${planId}`);
  return data;
}

/** Create a new training plan. */
export async function createTrainingPlan(request: CreateTrainingPlanRequest): Promise<RawTrainingPlanDetail> {
  const { data } = await api.post<RawTrainingPlanDetail>('/training/plans', request);
  return data;
}

/** Copies a plan to a client as a new Draft. Answers 201. */
export async function copyTrainingPlan(
  planId: string,
  request: CopyTrainingPlanRequest,
): Promise<CopyTrainingPlanResponse> {
  const { data } = await api.post<CopyTrainingPlanResponse>(
    `/training/plans/${encodeURIComponent(planId)}/copy`,
    request,
  );
  return data;
}

/** Delete a training plan. */
export async function deleteTrainingPlan(planId: string): Promise<void> {
  await api.delete(`/training/plans/${planId}`);
}

/** Mark a training plan as completed. */
export async function completeTrainingPlan(
  planId: string,
  version: number,
): Promise<RawTrainingPlanDetail> {
  const { data } = await api.post<RawTrainingPlanDetail>(
    `/training/plans/${planId}/complete`,
    { version },
  );
  return data;
}

/** Link or unlink a questionnaire response to a training plan. */
export async function linkTrainingQuestionnaire(
  planId: string,
  questionnaireResponseId: string | null,
  version: number,
): Promise<RawTrainingPlanDetail> {
  const { data } = await api.put<RawTrainingPlanDetail>(
    `/training/plans/${planId}/link-questionnaire`,
    { questionnaireResponseId, version },
  );
  return data;
}

/** Response from the retroactive session-finish endpoint. */
export interface FinishSessionResponse {
  workoutLogId: string;
  planId: string;
  sessionId: string;
  completedAt: string;
}

/**
 * Marks a past unfinished session as completed on behalf of the client.
 *
 * Errors:
 *   404: plan not found or not owned, or the session is not in it
 *   409: SESSION_ALREADY_COMPLETED, SESSION_NOT_STARTED, session_locked, TRAINING_COMPLETION_VERSION_CONFLICT
 */
export async function finishSession(
  planId: string,
  sessionId: string,
): Promise<FinishSessionResponse> {
  const { data } = await api.post<FinishSessionResponse>(
    `/trainer/training/plans/${planId}/sessions/${sessionId}/finish`,
    {},
  );
  return data;
}

/** Get exercise progress for a client. */
export async function getExerciseProgress(
  clientId: string,
  exerciseId: string,
): Promise<ExerciseProgressResponse> {
  const { data } = await api.get<ExerciseProgressResponse>(
    `/training/clients/${clientId}/progress/${exerciseId}`,
  );
  return data;
}
