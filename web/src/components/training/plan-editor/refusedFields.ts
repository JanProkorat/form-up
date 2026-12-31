import type { WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { getProblemBody } from '@/lib/api-errors';

export interface RefusedPlace {
  sessionId: string;
  weekNumber: number;
  dayOfWeek: number;
  name: string;
  /** Set when the refused field belongs to one exercise. */
  exercise?: string;
  /** The server's error for this place, as a problem body of its own. */
  problem: { errors: unknown[] };
}

// A template's path goes through `days[d]`; a client plan's numbers the week's sessions across its days.
const SESSION_PATH = /^weeks\[(\d+)\](?:\.days\[(\d+)\])?\.sessions\[(\d+)\](.*)$/i;
const EXERCISE_PATH = /^(?:\.workouts\[(\d+)\])?\.(?:standaloneExercises|exercises)\[(\d+)\]/i;

function placeOf(path: string, sent: WeeksDoc): Omit<RefusedPlace, 'problem'> | undefined {
  const match = SESSION_PATH.exec(path);
  if (!match) {
    return undefined;
  }
  const week = sent.weeks[Number(match[1])];
  const days = week?.days ?? [];
  const inDays = match[2] === undefined ? days : days.slice(Number(match[2]), Number(match[2]) + 1);
  const found = inDays.flatMap((day) => (day.sessions ?? []).map((session) => ({ day, session })))[Number(match[3])];
  if (!found?.session.sessionId) {
    return undefined;
  }
  const rest = EXERCISE_PATH.exec(match[4] ?? '');
  const exercises = rest?.[1] === undefined ? found.session.standaloneExercises : found.session.workouts?.[Number(rest[1])]?.exercises;
  return {
    sessionId: found.session.sessionId,
    weekNumber: week?.weekNumber ?? Number(match[1]) + 1,
    dayOfWeek: found.day.dayOfWeek ?? 1,
    name: found.session.name ?? '',
    exercise: rest ? (exercises?.[Number(rest[2])]?.exerciseName ?? undefined) : undefined,
  };
}

/** The sessions a refused save's field errors point at, in the order the server listed them. */
export function refusedPlaces(error: unknown, sent: WeeksDoc): RefusedPlace[] {
  const errors: unknown = getProblemBody(error)?.errors;
  if (!Array.isArray(errors)) {
    return [];
  }
  return (errors as unknown[]).flatMap((entry) => {
    const name = typeof entry === 'object' && entry !== null ? (entry as { name?: unknown }).name : undefined;
    const place = typeof name === 'string' ? placeOf(name, sent) : undefined;
    return place ? [{ ...place, problem: { errors: [entry] } }] : [];
  });
}
