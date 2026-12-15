/**
 * Glue between a template's `TrainingSession` and the Sessions editor's block draft, plus the Session view's document
 * operations (write a session back, link it to a library session, copy it to other weeks).
 *
 * The draft keeps numbers as text and mints client keys; the session keeps ids. `ExerciseIds` remembers which draft row
 * is which saved exercise, so a write-back keeps every id the session already had.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  WorkoutFormat,
  type CreateSessionTemplateRequest,
  type SessionExercise,
  type TrainingSession,
  type TrainingWorkout,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import {
  blockFromExercise,
  buildUpdateRequest,
  toWorkoutFormat,
  type SessionBlock,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';
import {
  addSession,
  cloneSession,
  locateSession,
  MAX_SESSION_NAME_LENGTH,
  newId,
  sessionBlocks,
  workoutFromLibrary,
  type CapReason,
  type TemplateDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';

/** The saved `exerciseId` of each draft row, by the row's client key. */
export type ExerciseIds = Map<string, string>;

function byOrder<T extends { order?: number }>(items: readonly T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

// --- Session <-> draft -------------------------------------------------------------------------------------

/** The lettered blocks of a session. Existing workout and exercise ids are recorded in `ids`; client keys are fresh. */
export function blocksFromSession(session: TrainingSession, ids: ExerciseIds): SessionBlock[] {
  const entries: { order: number; rank: number; workout?: TrainingWorkout; exercise?: SessionExercise }[] = [
    ...(session.workouts ?? []).map((workout) => ({ order: workout.order ?? 0, rank: 0, workout })),
    ...(session.standaloneExercises ?? []).map((exercise) => ({ order: exercise.order ?? 0, rank: 1, exercise })),
  ];
  entries.sort((a, b) => a.order - b.order || a.rank - b.rank);
  const blocks: SessionBlock[] = [];
  for (const entry of entries) {
    const [block] = sessionBlocks({
      ...session,
      workouts: entry.workout ? [entry.workout] : [],
      standaloneExercises: entry.exercise ? [entry.exercise] : [],
    });
    if (!block) {
      continue;
    }
    const saved = entry.workout ? byOrder(entry.workout.exercises) : entry.exercise ? [entry.exercise] : [];
    block.exercises.forEach((row, index) => {
      const id = saved[index]?.exerciseId;
      if (id) {
        ids.set(row.key, id);
      }
    });
    blocks.push(block);
  }
  return blocks;
}

/** A draft with no blocks: only `blocks` matters to the block list, the rest are the defaults the request builder needs. */
function emptyDraft(session: TrainingSession): SessionDraft {
  return {
    name: session.name ?? '',
    description: '',
    notes: '',
    difficulty: ExerciseDifficulty.Beginner,
    estimatedMinutes: '',
    visibility: LibraryVisibility.Private,
    localizedNames: undefined,
    format: toWorkoutFormat(session.format) ?? WorkoutFormat.Standard,
    formatConfig: session.formatConfig ?? undefined,
    blocks: [],
  };
}

/** The draft the block list edits. */
export function draftFromSession(session: TrainingSession, ids: ExerciseIds): SessionDraft {
  return { ...emptyDraft(session), blocks: blocksFromSession(session, ids) };
}

/**
 * `base` with the blocks written back. Blocks are numbered 1..n in one sequence over workouts and standalone
 * exercises. A row with no saved id gets one (recorded in `ids`, so the next write-back keeps it).
 */
export function sessionFromBlocks(base: TrainingSession, blocks: readonly SessionBlock[], ids: ExerciseIds): TrainingSession {
  const request = buildUpdateRequest({ ...emptyDraft(base), blocks: [...blocks] }, 0);
  const idFor = (key: string): string => {
    const known = ids.get(key);
    if (known) {
      return known;
    }
    const minted = newId();
    ids.set(key, minted);
    return minted;
  };
  const workoutBlocks = blocks.filter((block) => block.kind === 'workout');
  const exerciseBlocks = blocks.filter((block) => block.kind === 'exercise');
  const workouts = (request.workouts ?? []).map((workout, index) => {
    const block = workoutBlocks[index];
    return {
      ...workout,
      workoutId: block?.workoutId || newId(),
      order: workout.order ?? 1,
      exercises: (workout.exercises ?? []).map((exercise, row) => ({ ...exercise, exerciseId: idFor(block?.exercises[row]?.key ?? '') })),
    };
  });
  const standaloneExercises = (request.standaloneExercises ?? []).map((exercise, index) => ({
    ...exercise,
    order: exercise.order ?? 1,
    exerciseId: idFor(exerciseBlocks[index]?.exercises[0]?.key ?? ''),
  }));
  return { ...base, workouts, standaloneExercises, allExercises: undefined };
}

/** A block for a library workout (fresh ids). */
export function newBlockFromWorkout(workout: WorkoutTemplateResponse, ids: ExerciseIds): SessionBlock {
  const [block] = blocksFromSession({ workouts: [workoutFromLibrary(workout, 1)], standaloneExercises: [] }, ids);
  if (!block) {
    throw new Error('A library workout always makes one block.');
  }
  return block;
}

/** A block for one library exercise, planned like a new row in the workout editor. */
export function newBlockFromExercise(ref: ExerciseRef, ids: ExerciseIds): SessionBlock {
  const block = blockFromExercise(ref);
  for (const row of block.exercises) {
    ids.set(row.key, newId());
  }
  return block;
}

/** A new session named after the exercise, holding it as its only standalone block (order 1, default sets). */
export function sessionFromExercise(ref: ExerciseRef, sessionId: string = newId()): TrainingSession {
  const ids: ExerciseIds = new Map();
  const base: TrainingSession = { sessionId, name: ref.name.slice(0, MAX_SESSION_NAME_LENGTH), order: 1, workouts: [], standaloneExercises: [] };
  return sessionFromBlocks(base, [newBlockFromExercise(ref, ids)], ids);
}

// --- Document operations -----------------------------------------------------------------------------------

/** The document with one session replaced; the same document when the session is not in it. */
export function replaceSession(doc: TemplateDoc, sessionId: string, session: TrainingSession): TemplateDoc {
  if (!locateSession(doc, sessionId)) {
    return doc;
  }
  return {
    ...doc,
    weeks: doc.weeks.map((week) => ({
      ...week,
      days: (week.days ?? []).map((day) => ({
        ...day,
        sessions: (day.sessions ?? []).map((candidate) => (candidate.sessionId === sessionId ? session : candidate)),
      })),
    })),
  };
}

/** Links a session to the library session it was saved as. */
export function linkSessionSource(doc: TemplateDoc, sessionId: string, templateId: string): TemplateDoc {
  const found = locateSession(doc, sessionId);
  return found ? replaceSession(doc, sessionId, { ...found.session, sourceSessionTemplateId: templateId }) : doc;
}

export interface CopyToWeeksResult {
  doc: TemplateDoc;
  /** The weeks that got a copy. */
  copied: number[];
  /** The weeks refused for a cap (14 sessions); the others still copied. */
  refused: { weekNumber: number; reason: CapReason }[];
}

/** Copies a session to the same weekday of each chosen week, with fresh ids. A full week is refused on its own. */
export function copySessionToWeeks(doc: TemplateDoc, sessionId: string, weekNumbers: readonly number[]): CopyToWeeksResult {
  const found = locateSession(doc, sessionId);
  const result: CopyToWeeksResult = { doc, copied: [], refused: [] };
  if (!found) {
    return result;
  }
  for (const weekNumber of weekNumbers) {
    if (weekNumber === found.weekNumber) {
      continue;
    }
    const placed = addSession(result.doc, weekNumber, found.dayOfWeek, cloneSession(found.session));
    if (!placed.ok) {
      result.refused.push({ weekNumber, reason: placed.reason });
    } else if (placed.doc !== result.doc) {
      result.doc = placed.doc;
      result.copied.push(weekNumber);
    }
  }
  return result;
}

/** The request that saves a session of the template to the caller's library. Left without visibility: the server's default is Private. */
export function buildCreateSessionRequest(session: TrainingSession): CreateSessionTemplateRequest {
  const format = toWorkoutFormat(session.format);
  return {
    name: session.name ?? '',
    format: format ?? undefined,
    formatConfig: format && format !== WorkoutFormat.Standard ? (session.formatConfig ?? undefined) : undefined,
    workouts: session.workouts ?? [],
    standaloneExercises: session.standaloneExercises ?? [],
  };
}
