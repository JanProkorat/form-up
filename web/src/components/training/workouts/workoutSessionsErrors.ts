import {
  readSessionRef,
  readSessionUsingRef,
  refsOf,
  type PublicSessionRef,
  type SessionUsingRef,
} from '@/components/training/exercises/ExerciseDrawerModel';
import { getErrorCode, getProblemBody } from '@/lib/api-errors';

export const WORKOUT_USED_IN_PUBLIC_SESSION = 'WORKOUT_USED_IN_PUBLIC_SESSION';
export const WORKOUT_USED_IN_SESSIONS = 'WORKOUT_USED_IN_SESSIONS';

/**
 * The own Public sessions a refused private switch of a workout names, or null when the error is another one or the
 * list is empty or unusable (the caller then shows the generic message). The field is not in the generated client.
 */
export function publicSessionsOf(error: unknown): PublicSessionRef[] | null {
  if (getErrorCode(error) !== WORKOUT_USED_IN_PUBLIC_SESSION) {
    return null;
  }
  const sessions = refsOf(getProblemBody(error)?.publicSessions, readSessionRef);
  return sessions && sessions.length > 0 ? sessions : null;
}

/** The own sessions a refused workout delete names, or null when the error is another one or the list is empty or unusable. */
export function sessionsUsingWorkoutOf(error: unknown): SessionUsingRef[] | null {
  if (getErrorCode(error) !== WORKOUT_USED_IN_SESSIONS) {
    return null;
  }
  const sessions = refsOf(getProblemBody(error)?.sessions, readSessionUsingRef);
  return sessions && sessions.length > 0 ? sessions : null;
}
