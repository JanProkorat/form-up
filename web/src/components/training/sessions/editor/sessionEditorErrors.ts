import { getErrorCode, getProblemBody } from '@/lib/api-errors';

export const CONFLICT_CODE = 'SESSION_TEMPLATE_VERSION_CONFLICT';
export const PRIVATE_CONTENT_CODE = 'SESSION_TEMPLATE_HAS_PRIVATE_CONTENT';

/** Every code a failed request names: the top-level `errorCode`, then each error's `code` and `reason`. */
export function errorCodes(error: unknown): string[] {
  const codes = [getErrorCode(error)];
  const errors = getProblemBody(error)?.errors;
  if (Array.isArray(errors)) {
    for (const entry of errors as unknown[]) {
      if (typeof entry === 'object' && entry !== null) {
        const { code, reason } = entry as { code?: unknown; reason?: unknown };
        codes.push(typeof code === 'string' ? code : null, typeof reason === 'string' ? reason : null);
      }
    }
  }
  return codes.filter((code): code is string => code !== null);
}

function namesOf(list: unknown): string[] {
  if (!Array.isArray(list)) {
    return [];
  }
  const names: string[] = [];
  for (const entry of list as unknown[]) {
    if (typeof entry === 'object' && entry !== null) {
      const { name } = entry as { name?: unknown };
      if (typeof name === 'string' && name !== '') {
        names.push(name);
      }
    }
  }
  return names;
}

export interface PrivateContent {
  workouts: string[];
  exercises: string[];
}

/** The private workouts and exercises a refused public save names; the fields are not in the generated client. */
export function privateContentOf(error: unknown): PrivateContent {
  const body = getProblemBody(error);
  return { workouts: namesOf(body?.privateWorkouts), exercises: namesOf(body?.privateExercises) };
}
