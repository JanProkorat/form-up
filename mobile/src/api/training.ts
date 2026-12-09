import { api } from '@/api/client';
import { getErrorStatus } from '@/api/errors';
import { getTopLevelErrorCode } from '@/api/nutrition';
import type {
  AbandonWorkoutResponse,
  GetFullTrainingPlanResponse,
  GetTodaySessionResponse,
  GetWorkoutLogsResponse,
  GoLiveResponse,
  StartWorkoutResponse,
  UpdateWorkoutRequest,
  WorkoutLogDetail,
} from '@/api/generated';

/** Page size of the workout history list. */
export const WORKOUT_LOGS_PAGE_SIZE = 50;

/** Today's planned sessions; a client without a plan gets a 404. */
export function fetchTodaySession(signal?: AbortSignal): Promise<GetTodaySessionResponse> {
  return api.getTodaySessionEndpoint(signal);
}

/** One plan with its published weeks (GET /client/training/plans/{planId}). */
export function fetchFullTrainingPlan(planId: string, signal?: AbortSignal): Promise<GetFullTrainingPlanResponse> {
  return api.getFullTrainingPlanEndpoint(planId, signal);
}

/** One workout log (GET /client/training/logs/{logId}). */
export function fetchWorkoutLog(logId: string, signal?: AbortSignal): Promise<WorkoutLogDetail> {
  return api.getWorkoutLogEndpoint(logId, signal);
}

/** The client's workout logs, newest first (GET /client/training/logs). */
export function fetchWorkoutLogs(page: number, signal?: AbortSignal): Promise<GetWorkoutLogsResponse> {
  return api.getWorkoutLogsEndpoint(page, WORKOUT_LOGS_PAGE_SIZE, signal);
}

/** Starts a draft log for one session (POST /client/training/logs). */
export function startWorkout(planId: string, sessionId: string): Promise<StartWorkoutResponse> {
  return api.startWorkoutEndpoint({ planId, sessionId });
}

/** Takes the live lock of the session (POST /client/training/logs/{logId}/go-live). */
export function goLive(logId: string): Promise<GoLiveResponse> {
  return api.goLiveEndpoint(logId);
}

/** Replaces the whole list of exercises and sets of the log (PUT /client/training/logs/{logId}). */
export function saveWorkoutLog(logId: string, request: UpdateWorkoutRequest): Promise<WorkoutLogDetail> {
  return api.updateWorkoutEndpoint(logId, request);
}

/** Finishes the log and releases the live lock. */
export function completeWorkout(logId: string): Promise<WorkoutLogDetail> {
  return api.completeWorkoutEndpoint(logId);
}

/** Discards the draft log and releases the live lock. */
export function abandonWorkout(logId: string): Promise<AbandonWorkoutResponse> {
  return api.abandonWorkoutEndpoint(logId);
}

/** What a failed training call means for the screen. */
export type TrainingFailure = 'notFound' | 'forbidden' | 'locked' | 'alreadyCompleted' | 'other';

const SESSION_LOCKED = 'session_locked';
const SESSION_ALREADY_COMPLETED = 'session_already_completed';

/** Classifies a failed call by its status and top-level error code. */
export function trainingFailure(error: unknown): TrainingFailure {
  const code = getTopLevelErrorCode(error)?.toLowerCase();
  if (code === SESSION_LOCKED) return 'locked';
  if (code === SESSION_ALREADY_COMPLETED) return 'alreadyCompleted';
  const status = getErrorStatus(error);
  if (status === 404) return 'notFound';
  if (status === 403) return 'forbidden';
  return 'other';
}
