/**
 * The plan editor's document and every pure operation on it: placing library sessions and workouts on a day, moving and
 * copying chips, the per-week load, undo/redo and the client guard that mirrors the server's validator. The operations
 * work on any {@link WeeksDoc}; building a document from a saved template and its update request are template-only.
 *
 * The document keeps the API's own session/workout/exercise shapes, so a save sends back what it loaded.
 */
import {
  WorkoutFormat,
  type ExerciseDifficulty,
  type MuscleGroup,
  type TrainingTemplateGoal,
  type SessionExercise,
  type SessionTemplateDetailResponse,
  type TemplateExerciseSetRequest,
  type TemplateSessionExerciseRequest,
  type TemplateSessionRequest,
  type TemplateWorkoutRequest,
  type TrainingDay,
  type TrainingPlanTemplateDetailDto,
  type TrainingPlanTemplateDayRequest,
  type TrainingPlanTemplateWeekRequest,
  type TrainingSession,
  type TrainingTemplateWeek,
  type TrainingWorkout,
  type UpdateExerciseSetRequest,
  type UpdateSessionExerciseRequest,
  type UpdateSessionRequest,
  type UpdateTrainingPlanTemplateRequest,
  type WodConfig,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import {
  blockMinutes,
  draftExerciseFrom,
  blockView,
  estimateMinutes,
  toWorkoutFormat,
  type PlanFields,
  type SessionBlock,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { newKey, validateDraft } from '@/components/training/workouts/editor/workoutEditorModel';

export const MAX_WEEKS = 52;
export const MAX_SESSIONS_PER_WEEK = 14;
export const MAX_WORKOUTS_PER_SESSION = 14;
export const MAX_EXERCISES_PER_WORKOUT = 30;
export const MAX_SESSION_NAME_LENGTH = 200;
export const MAX_UNDO_STEPS = 50;
export const DAYS_IN_WEEK = 7;

/** What every operation needs of an editable document; each editor adds its own info fields. */
export interface WeeksDoc {
  name: string;
  description: string;
  /** Weekdays (1 = Monday … 7 = Sunday) trained on. */
  trainingDays: number[];
  weeks: TrainingTemplateWeek[];
}

/** The editable template: its info (edited by the Template info tab) and its week tree. */
export interface TemplateDoc extends WeeksDoc {
  goal: TrainingTemplateGoal | undefined;
  difficulty: ExerciseDifficulty | undefined;
}

/** The cap a refused change would have broken. */
export type CapReason = 'weeks' | 'weekSessions' | 'sessionWorkouts' | 'workoutExercises';

export type OpResult<D extends WeeksDoc = TemplateDoc> = { ok: true; doc: D } | { ok: false; reason: CapReason };

/** A custom session that is not in the week tree yet: it has no block, and the server refuses a session without one. */
export interface SessionDraftTarget {
  weekNumber: number;
  dayOfWeek: number;
  sessionId: string;
}

/** A fresh GUID for a session, workout or exercise; crypto only, so CodeQL accepts it for session ids. */
export function newId(): string {
  return globalThis.crypto.randomUUID();
}

/** A fresh id for a custom session that is not in the week tree yet. */
export const newDraftSessionId = newId;

// --- Reading -----------------------------------------------------------------------------------------------

function byOrder<T extends { order?: number }>(items: readonly T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function emptyDay(dayOfWeek: number): TrainingDay {
  return { dayOfWeek, sessions: [] };
}

/** A week with its seven days in Monday-to-Sunday order, each session list ordered. */
export function normalizeWeek(week: TrainingTemplateWeek): TrainingTemplateWeek {
  const days: TrainingDay[] = [];
  for (let dayOfWeek = 1; dayOfWeek <= DAYS_IN_WEEK; dayOfWeek += 1) {
    const found = week.days?.find((day) => day.dayOfWeek === dayOfWeek);
    days.push({
      ...(found ?? emptyDay(dayOfWeek)),
      dayOfWeek,
      sessions: byOrder(found?.sessions).map((session) => ({
        ...session,
        sessionId: session.sessionId ?? newId(),
        workouts: session.workouts ?? [],
        standaloneExercises: session.standaloneExercises ?? [],
        // Computed on the server and never sent back: keeping it would only make saved copies look edited.
        allExercises: undefined,
      })),
    });
  }
  return { ...week, days };
}

/** The document a saved template opens as. */
export function docFromDetail(detail: TrainingPlanTemplateDetailDto): TemplateDoc {
  return {
    name: detail.name ?? '',
    description: detail.description ?? '',
    goal: detail.goal ?? undefined,
    difficulty: detail.difficulty ?? undefined,
    trainingDays: [...(detail.trainingDays ?? [])],
    weeks: [...(detail.weeks ?? [])].sort((a, b) => (a.weekNumber ?? 0) - (b.weekNumber ?? 0)).map(normalizeWeek),
  };
}

export function docSignature(doc: WeeksDoc): string {
  return JSON.stringify(doc);
}

// --- Queries -----------------------------------------------------------------------------------------------

export function dayOf(week: TrainingTemplateWeek, dayOfWeek: number): TrainingDay | undefined {
  return week.days?.find((day) => day.dayOfWeek === dayOfWeek);
}

export function weekSessionCount(week: TrainingTemplateWeek): number {
  return (week.days ?? []).reduce((total, day) => total + (day.sessions?.length ?? 0), 0);
}

/** The week and day a session sits on, or undefined. */
export function locateSession(doc: WeeksDoc, sessionId: string): { weekNumber: number; dayOfWeek: number; session: TrainingSession } | undefined {
  for (const week of doc.weeks) {
    for (const day of week.days ?? []) {
      const session = day.sessions?.find((candidate) => candidate.sessionId === sessionId);
      if (session) {
        return { weekNumber: week.weekNumber ?? 0, dayOfWeek: day.dayOfWeek ?? 0, session };
      }
    }
  }
  return undefined;
}

/**
 * True when a day with no session reads as rest. An empty `trainingDays` means the template never set them, so no
 * day is rest.
 */
export function isRestDay(doc: WeeksDoc, dayOfWeek: number): boolean {
  return doc.trainingDays.length > 0 && !doc.trainingDays.includes(dayOfWeek);
}

/**
 * Where a library "+" puts a session: the first training day with no session, scanning week by week. When every
 * training day is taken, the first training day of the first week with room.
 */
export function nextFreeDay(doc: WeeksDoc): { weekNumber: number; dayOfWeek: number } | undefined {
  const trainable = (day: TrainingDay) => !isRestDay(doc, day.dayOfWeek ?? 0);
  for (const week of doc.weeks) {
    const free = (week.days ?? []).find((day) => trainable(day) && (day.sessions?.length ?? 0) === 0);
    if (free) {
      return { weekNumber: week.weekNumber ?? 0, dayOfWeek: free.dayOfWeek ?? 0 };
    }
  }
  for (const week of doc.weeks) {
    const first = (week.days ?? []).find(trainable);
    if (first && weekSessionCount(week) < MAX_SESSIONS_PER_WEEK) {
      return { weekNumber: week.weekNumber ?? 0, dayOfWeek: first.dayOfWeek ?? 0 };
    }
  }
  return undefined;
}

// --- Minutes and load --------------------------------------------------------------------------------------

/** A session's workouts and standalone exercises as lettered blocks, in their shared order. */
export function sessionBlocks(session: TrainingSession, planFields: PlanFields = 'drop'): SessionBlock[] {
  const sessionFormat = toWorkoutFormat(session.format) ?? WorkoutFormat.Standard;
  const entries: { order: number; rank: number; block: SessionBlock }[] = [];
  for (const workout of session.workouts ?? []) {
    const own = toWorkoutFormat(workout.format);
    entries.push({
      order: workout.order ?? 0,
      rank: 0,
      block: {
        key: newKey('b'),
        kind: 'workout',
        workoutId: workout.workoutId ?? '',
        name: workout.name ?? '',
        notes: workout.notes ?? '',
        format: own ?? sessionFormat,
        formatConfig: own ? (workout.formatConfig ?? undefined) : (session.formatConfig ?? undefined),
        source: null,
        exercises: byOrder(workout.exercises).map((exercise) => draftExerciseFrom(exercise, planFields)),
      },
    });
  }
  for (const exercise of session.standaloneExercises ?? []) {
    const draft = draftExerciseFrom(exercise, planFields);
    entries.push({
      order: exercise.order ?? 0,
      rank: 1,
      block: {
        key: newKey('b'),
        kind: 'exercise',
        workoutId: '',
        name: draft.exerciseName,
        notes: '',
        format: draft.format ?? WorkoutFormat.Standard,
        formatConfig: draft.formatConfig,
        source: null,
        exercises: [draft],
      },
    });
  }
  return entries.sort((a, b) => a.order - b.order || a.rank - b.rank).map((entry) => entry.block);
}

/** The minutes a session takes, worked out the way the Session editor works them out. */
export function sessionMinutes(session: TrainingSession): number {
  return estimateMinutes(sessionBlocks(session));
}

/** One workout (or loose exercise) of a session tile's bar. */
export interface SessionBarSegment {
  name: string;
  format: WorkoutFormat;
  minutes: number;
  /** Main muscles of the segment's exercises, first-seen order, each once. */
  bodyParts: MuscleGroup[];
}

function distinctBodyParts(exerciseIds: readonly string[], bodyParts: Record<string, MuscleGroup[]> | undefined): MuscleGroup[] {
  const seen: MuscleGroup[] = [];
  for (const id of exerciseIds) {
    for (const muscle of bodyParts?.[id] ?? []) {
      if (!seen.includes(muscle)) {
        seen.push(muscle);
      }
    }
  }
  return seen;
}

/** The session's workouts in order, each with its format, minutes and body parts: the segments of the tile's bar. */
export function sessionBarSegments(session: TrainingSession, bodyParts: Record<string, MuscleGroup[]> | undefined): SessionBarSegment[] {
  return sessionBlocks(session).map((block) => ({
    name: block.name,
    format: block.format,
    minutes: blockMinutes(block),
    bodyParts: distinctBodyParts(
      block.exercises.map((exercise) => exercise.exerciseExternalId),
      bodyParts,
    ),
  }));
}

/** Main muscles of every exercise in the session, first-seen order, each once. */
export function sessionBodyParts(segments: readonly SessionBarSegment[]): MuscleGroup[] {
  const seen: MuscleGroup[] = [];
  for (const muscle of segments.flatMap((segment) => segment.bodyParts)) {
    if (!seen.includes(muscle)) {
      seen.push(muscle);
    }
  }
  return seen;
}

/** The sum of a week's session minutes. */
export function weekLoad(week: TrainingTemplateWeek): number {
  return (week.days ?? []).reduce(
    (total, day) => total + (day.sessions ?? []).reduce((daySum, session) => daySum + sessionMinutes(session), 0),
    0,
  );
}

// --- Building sessions -------------------------------------------------------------------------------------

function cloneExercise(exercise: SessionExercise, order: number, planFields: PlanFields): SessionExercise {
  if (planFields === 'keep') {
    return {
      ...exercise,
      exerciseId: newId(),
      order,
      slots: exercise.slots ? [...exercise.slots] : undefined,
      sets: (exercise.sets ?? []).map((set) => ({ ...set })),
    };
  }
  return {
    ...exercise,
    exerciseId: newId(),
    order,
    // The backend refuses slots, supersets and goals on a session (only workout templates use them).
    slots: undefined,
    supersetGroup: undefined,
    goal: undefined,
    sets: (exercise.sets ?? []).map((set) => ({ ...set, repsMax: undefined })),
  };
}

function cloneWorkout(workout: TrainingWorkout, order: number, planFields: PlanFields): TrainingWorkout {
  return {
    ...workout,
    workoutId: newId(),
    order,
    exercises: byOrder(workout.exercises).map((exercise, index) => cloneExercise(exercise, index + 1, planFields)),
  };
}

/** A workout block (fresh ids) from a library workout. */
export function workoutFromLibrary(workout: WorkoutTemplateResponse, order = 1, planFields: PlanFields = 'drop'): TrainingWorkout {
  const format = toWorkoutFormat(workout.defaultFormat);
  return cloneWorkout(
    {
      name: workout.name ?? '',
      notes: workout.notes ?? undefined,
      format,
      formatConfig: format ? (workout.defaultFormatConfig ?? undefined) : undefined,
      exercises: workout.defaultExercises ?? [],
    },
    order,
    planFields,
  );
}

/** A new session whose first block A is this library workout. */
export function sessionFromWorkout(workout: WorkoutTemplateResponse, sessionId: string = newId(), planFields: PlanFields = 'drop'): TrainingSession {
  return {
    sessionId,
    name: (workout.name ?? '').slice(0, MAX_SESSION_NAME_LENGTH),
    order: 1,
    workouts: [workoutFromLibrary(workout, 1, planFields)],
    standaloneExercises: [],
  };
}

/** A copy of a library session (fresh ids, orders renumbered) linked to it by `sourceSessionTemplateId`. */
export function sessionFromLibrary(detail: SessionTemplateDetailResponse, planFields: PlanFields = 'drop'): TrainingSession {
  const entries = [
    ...(detail.workouts ?? []).map((workout) => ({ order: workout.order ?? 0, rank: 0, workout, exercise: undefined as SessionExercise | undefined })),
    ...(detail.standaloneExercises ?? []).map((exercise) => ({ order: exercise.order ?? 0, rank: 1, workout: undefined as TrainingWorkout | undefined, exercise })),
  ].sort((a, b) => a.order - b.order || a.rank - b.rank);
  const workouts: TrainingWorkout[] = [];
  const standaloneExercises: SessionExercise[] = [];
  entries.forEach((entry, index) => {
    if (entry.workout) {
      workouts.push(cloneWorkout(entry.workout, index + 1, planFields));
    } else if (entry.exercise) {
      standaloneExercises.push(cloneExercise(entry.exercise, index + 1, planFields));
    }
  });
  const format = toWorkoutFormat(detail.format);
  const notes = (detail.notes ?? '').trim();
  return {
    sessionId: newId(),
    name: (detail.name ?? '').slice(0, MAX_SESSION_NAME_LENGTH),
    notes: notes === '' ? undefined : notes,
    order: 1,
    // A Standard session names its format only when it carries a config (rounds, rest between rounds, scoring).
    format: format && (format !== WorkoutFormat.Standard || detail.formatConfig) ? format : undefined,
    formatConfig: format ? (detail.formatConfig ?? undefined) : undefined,
    sourceSessionTemplateId: detail.templateId,
    workouts,
    standaloneExercises,
  };
}

/** A copy of a session already in the document: new ids, same content. */
export function cloneSession(session: TrainingSession, planFields: PlanFields = 'drop'): TrainingSession {
  const copy = sessionFromLibrary(
    {
      templateId: session.sourceSessionTemplateId,
      name: session.name,
      format: session.format,
      formatConfig: session.formatConfig,
      workouts: session.workouts,
      standaloneExercises: session.standaloneExercises,
    },
    planFields,
  );
  // A kept document is copied as it is, down to an explicit Standard format a library session would leave out.
  const format = planFields === 'keep' ? { format: session.format, formatConfig: session.formatConfig } : {};
  return { ...copy, ...format, notes: session.notes };
}

function nextBlockOrder(session: TrainingSession): number {
  const orders = [...(session.workouts ?? []).map((workout) => workout.order ?? 0), ...(session.standaloneExercises ?? []).map((exercise) => exercise.order ?? 0)];
  return orders.length === 0 ? 1 : Math.max(...orders) + 1;
}

// --- Editing -----------------------------------------------------------------------------------------------

function renumber(sessions: TrainingSession[]): TrainingSession[] {
  return sessions.map((session, index) => (session.order === index + 1 ? session : { ...session, order: index + 1 }));
}

function mapDay<D extends WeeksDoc>(doc: D, weekNumber: number, dayOfWeek: number, update: (sessions: TrainingSession[]) => TrainingSession[]): D {
  return {
    ...doc,
    weeks: doc.weeks.map((week) =>
      week.weekNumber !== weekNumber
        ? week
        : {
            ...week,
            days: (week.days ?? []).map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, sessions: renumber(update(day.sessions ?? [])) } : day)),
          },
    ),
  };
}

function weekOf(doc: WeeksDoc, weekNumber: number): TrainingTemplateWeek | undefined {
  return doc.weeks.find((week) => week.weekNumber === weekNumber);
}

/** Appends a new session to a day; refused when the week already holds 14 sessions. */
export function addSession<D extends WeeksDoc>(doc: D, weekNumber: number, dayOfWeek: number, session: TrainingSession, at?: number): OpResult<D> {
  const week = weekOf(doc, weekNumber);
  if (!week || !dayOf(week, dayOfWeek)) {
    return { ok: true, doc };
  }
  if (weekSessionCount(week) >= MAX_SESSIONS_PER_WEEK) {
    return { ok: false, reason: 'weekSessions' };
  }
  return {
    ok: true,
    doc: mapDay(doc, weekNumber, dayOfWeek, (sessions) => {
      const index = at === undefined ? sessions.length : Math.min(Math.max(at, 0), sessions.length);
      return [...sessions.slice(0, index), session, ...sessions.slice(index)];
    }),
  };
}

function clampIndex(at: number | undefined, length: number): number {
  return at === undefined ? length : Math.min(Math.max(at, 0), length);
}

/**
 * A copy of a chip placed on a day (Alt-drag). `at` counts the day's sessions without the original, like
 * {@link moveSession}; none means the end.
 */
export function copySession<D extends WeeksDoc>(
  doc: D,
  sessionId: string,
  weekNumber: number,
  dayOfWeek: number,
  at?: number,
  planFields: PlanFields = 'drop',
): OpResult<D> {
  const found = locateSession(doc, sessionId);
  if (!found) {
    return { ok: true, doc };
  }
  let index = at;
  if (at !== undefined && found.weekNumber === weekNumber && found.dayOfWeek === dayOfWeek) {
    const from = (dayOf(weekOf(doc, weekNumber) as TrainingTemplateWeek, dayOfWeek)?.sessions ?? []).findIndex((session) => session.sessionId === sessionId);
    // The original stays in the list: an index past its slot shifts by one.
    index = at < from ? at : at + 1;
  }
  return addSession(doc, weekNumber, dayOfWeek, cloneSession(found.session, planFields), index);
}

/**
 * Moves a chip onto a day. `at` is the insertion index among the day's other sessions (the moved chip not counted);
 * none means the end of another day and no change on its own day. Landing on its own slot changes nothing. Refused when it lands in a different, full week.
 */
export function moveSession<D extends WeeksDoc>(doc: D, sessionId: string, weekNumber: number, dayOfWeek: number, at?: number): OpResult<D> {
  const found = locateSession(doc, sessionId);
  const target = weekOf(doc, weekNumber);
  if (!found || !target || !dayOf(target, dayOfWeek)) {
    return { ok: true, doc };
  }
  if (found.weekNumber === weekNumber && found.dayOfWeek === dayOfWeek) {
    // Without a position (Day view drop) the own day is a no-op, as before.
    if (at === undefined) {
      return { ok: true, doc };
    }
    const sessions = dayOf(target, dayOfWeek)?.sessions ?? [];
    const from = sessions.findIndex((session) => session.sessionId === sessionId);
    const others = sessions.filter((session) => session.sessionId !== sessionId);
    const index = clampIndex(at, others.length);
    if (index === from) {
      return { ok: true, doc };
    }
    return { ok: true, doc: mapDay(doc, weekNumber, dayOfWeek, () => [...others.slice(0, index), found.session, ...others.slice(index)]) };
  }
  if (found.weekNumber !== weekNumber && weekSessionCount(target) >= MAX_SESSIONS_PER_WEEK) {
    return { ok: false, reason: 'weekSessions' };
  }
  const without = mapDay(doc, found.weekNumber, found.dayOfWeek, (sessions) => sessions.filter((session) => session.sessionId !== sessionId));
  return {
    ok: true,
    doc: mapDay(without, weekNumber, dayOfWeek, (sessions) => {
      const index = clampIndex(at, sessions.length);
      return [...sessions.slice(0, index), found.session, ...sessions.slice(index)];
    }),
  };
}

/** The document without one session (its day keeps the others). */
export function removeSession<D extends WeeksDoc>(doc: D, sessionId: string): D {
  const found = locateSession(doc, sessionId);
  if (!found) {
    return doc;
  }
  return mapDay(doc, found.weekNumber, found.dayOfWeek, (sessions) => sessions.filter((session) => session.sessionId !== sessionId));
}

/** Puts a session at the position of another session of the same day; the same document for any other pair. */
export function reorderSession<D extends WeeksDoc>(doc: D, sessionId: string, beforeSessionId: string): D {
  const from = locateSession(doc, sessionId);
  const to = locateSession(doc, beforeSessionId);
  if (!from || !to || sessionId === beforeSessionId || from.weekNumber !== to.weekNumber || from.dayOfWeek !== to.dayOfWeek) {
    return doc;
  }
  return mapDay(doc, from.weekNumber, from.dayOfWeek, (sessions) => {
    const without = sessions.filter((session) => session.sessionId !== sessionId);
    const at = without.findIndex((session) => session.sessionId === beforeSessionId);
    const originalFrom = sessions.findIndex((session) => session.sessionId === sessionId);
    const originalTo = sessions.findIndex((session) => session.sessionId === beforeSessionId);
    // Moving down lands after the target, moving up lands before it.
    const index = originalFrom < originalTo ? at + 1 : at;
    return [...without.slice(0, index), from.session, ...without.slice(index)];
  });
}

/** Appends a workout to a session as its next block; refused at 14 workouts or 30 exercises in the workout. */
export function addWorkoutToSession<D extends WeeksDoc>(doc: D, sessionId: string, workout: TrainingWorkout): OpResult<D> {
  const found = locateSession(doc, sessionId);
  if (!found) {
    return { ok: true, doc };
  }
  if ((found.session.workouts?.length ?? 0) >= MAX_WORKOUTS_PER_SESSION) {
    return { ok: false, reason: 'sessionWorkouts' };
  }
  if ((workout.exercises?.length ?? 0) > MAX_EXERCISES_PER_WORKOUT) {
    return { ok: false, reason: 'workoutExercises' };
  }
  const block: TrainingWorkout = { ...workout, order: nextBlockOrder(found.session) };
  return {
    ok: true,
    doc: mapDay(doc, found.weekNumber, found.dayOfWeek, (sessions) =>
      sessions.map((session) => (session.sessionId === sessionId ? { ...session, workouts: [...(session.workouts ?? []), block] } : session)),
    ),
  };
}

/** Appends an empty week numbered after the last one; refused at 52 weeks. */
export function addWeek<D extends WeeksDoc>(doc: D): OpResult<D> {
  if (doc.weeks.length >= MAX_WEEKS) {
    return { ok: false, reason: 'weeks' };
  }
  const weekNumber = doc.weeks.reduce((highest, week) => Math.max(highest, week.weekNumber ?? 0), 0) + 1;
  return { ok: true, doc: { ...doc, weeks: [...doc.weeks, normalizeWeek({ weekNumber, days: [] })] } };
}

// --- Week operations ---------------------------------------------------------------------------------------

export const PROGRESSION_WEIGHT_STEP_KG = 2.5;

/** Weeks numbered 1..N in their order. */
function renumberWeeks(weeks: TrainingTemplateWeek[]): TrainingTemplateWeek[] {
  return weeks.map((week, index) => (week.weekNumber === index + 1 ? week : { ...week, weekNumber: index + 1 }));
}

function withWeeks<D extends WeeksDoc>(doc: D, weeks: TrainingTemplateWeek[]): D {
  return { ...doc, weeks: renumberWeeks(weeks) };
}

function mapWeekSessions(week: TrainingTemplateWeek, update: (session: TrainingSession) => TrainingSession): TrainingTemplateWeek {
  return { ...week, days: (week.days ?? []).map((day) => ({ ...day, sessions: (day.sessions ?? []).map(update) })) };
}

/** A copy of a week (fresh session ids) with its sessions kept in place. */
function cloneWeek(week: TrainingTemplateWeek, planFields: PlanFields): TrainingTemplateWeek {
  const copy = mapWeekSessions(normalizeWeek(week), (session) => cloneSession(session, planFields));
  // A cloned session restarts at order 1, so each day's order is rebuilt from its position.
  return { ...copy, days: (copy.days ?? []).map((day) => ({ ...day, sessions: renumber(day.sessions ?? []) })) };
}

function progressSet(set: NonNullable<SessionExercise['sets']>[number]): NonNullable<SessionExercise['sets']>[number] {
  if ((set.weightKg ?? 0) > 0) {
    return { ...set, weightKg: (set.weightKg ?? 0) + PROGRESSION_WEIGHT_STEP_KG };
  }
  if (set.reps !== undefined && set.reps !== null) {
    return { ...set, reps: set.reps + 1, repsMax: set.repsMax !== undefined && set.repsMax !== null ? set.repsMax + 1 : set.repsMax };
  }
  return set;
}

function progressExercise(exercise: SessionExercise): SessionExercise {
  return { ...exercise, sets: (exercise.sets ?? []).map(progressSet) };
}

/**
 * The session one step heavier: +2.5 kg on a weighted set, otherwise +1 rep. Only Standard blocks move, where a
 * workout's own format wins over the session's, like in {@link sessionBlocks}.
 */
export function progressSession(session: TrainingSession): TrainingSession {
  const sessionFormat = toWorkoutFormat(session.format) ?? WorkoutFormat.Standard;
  return {
    ...session,
    workouts: (session.workouts ?? []).map((workout) =>
      (toWorkoutFormat(workout.format) ?? sessionFormat) === WorkoutFormat.Standard
        ? { ...workout, exercises: (workout.exercises ?? []).map(progressExercise) }
        : workout,
    ),
    standaloneExercises: (session.standaloneExercises ?? []).map((exercise) =>
      (toWorkoutFormat(exercise.format) ?? WorkoutFormat.Standard) === WorkoutFormat.Standard ? progressExercise(exercise) : exercise,
    ),
  };
}

/** Appends a copy of the last week with fresh session ids, optionally one progression step further. Refused at 52 weeks. */
export function copyLastWeek<D extends WeeksDoc>(doc: D, progression: boolean, planFields: PlanFields = 'drop'): OpResult<D> {
  if (doc.weeks.length >= MAX_WEEKS) {
    return { ok: false, reason: 'weeks' };
  }
  const last = doc.weeks[doc.weeks.length - 1];
  if (!last) {
    return addWeek(doc);
  }
  const copy = cloneWeek(last, planFields);
  return { ok: true, doc: withWeeks(doc, [...doc.weeks, progression ? mapWeekSessions(copy, progressSession) : copy]) };
}

/** Inserts an empty week at a 0-based position, renumbering the weeks after it. Refused at 52 weeks. */
export function insertWeek<D extends WeeksDoc>(doc: D, at: number): OpResult<D> {
  if (doc.weeks.length >= MAX_WEEKS) {
    return { ok: false, reason: 'weeks' };
  }
  const index = Math.min(Math.max(at, 0), doc.weeks.length);
  return { ok: true, doc: withWeeks(doc, [...doc.weeks.slice(0, index), normalizeWeek({ weekNumber: index + 1, days: [] }), ...doc.weeks.slice(index)]) };
}

/** Puts a copy of a week right below it. Refused at 52 weeks. */
export function duplicateWeek<D extends WeeksDoc>(doc: D, weekNumber: number, planFields: PlanFields = 'drop'): OpResult<D> {
  const index = doc.weeks.findIndex((week) => week.weekNumber === weekNumber);
  if (index === -1) {
    return { ok: true, doc };
  }
  if (doc.weeks.length >= MAX_WEEKS) {
    return { ok: false, reason: 'weeks' };
  }
  return { ok: true, doc: withWeeks(doc, [...doc.weeks.slice(0, index + 1), cloneWeek(doc.weeks[index] as TrainingTemplateWeek, planFields), ...doc.weeks.slice(index + 1)]) };
}

/** What whole-week and weekday actions work around: past days and locked sessions. */
export interface LockSkips {
  day?: (weekNumber: number, dayOfWeek: number) => boolean;
  session?: (sessionId: string) => boolean;
}

function isLockedBy(skips: LockSkips | undefined, session: TrainingSession): boolean {
  return Boolean(skips?.session?.(session.sessionId ?? ''));
}

/** How many sessions clearing the week would remove. */
export function clearableSessionCount(week: TrainingTemplateWeek, skips?: LockSkips): number {
  return (week.days ?? []).reduce(
    (total, day) =>
      skips?.day?.(week.weekNumber ?? 0, day.dayOfWeek ?? 0) ? total : total + (day.sessions ?? []).filter((session) => !isLockedBy(skips, session)).length,
    0,
  );
}

/** Empties every day of a week; past days and locked sessions stay. */
export function clearWeek<D extends WeeksDoc>(doc: D, weekNumber: number, skips?: LockSkips): OpResult<D> {
  const week = weekOf(doc, weekNumber);
  if (!week || clearableSessionCount(week, skips) === 0) {
    return { ok: true, doc };
  }
  const days = (week.days ?? []).map((day) =>
    skips?.day?.(weekNumber, day.dayOfWeek ?? 0) ? day : { ...day, sessions: renumber((day.sessions ?? []).filter((session) => isLockedBy(skips, session))) },
  );
  return { ok: true, doc: { ...doc, weeks: doc.weeks.map((candidate) => (candidate === week ? { ...week, days } : candidate)) } };
}

/** Removes a week and renumbers the rest. The only week stays: the document needs at least one. */
export function deleteWeek<D extends WeeksDoc>(doc: D, weekNumber: number): OpResult<D> {
  if (doc.weeks.length <= 1 || !weekOf(doc, weekNumber)) {
    return { ok: true, doc };
  }
  return { ok: true, doc: withWeeks(doc, doc.weeks.filter((week) => week.weekNumber !== weekNumber)) };
}

/** Moves a week to another position (both by week number) and renumbers. */
export function moveWeek<D extends WeeksDoc>(doc: D, fromWeekNumber: number, toWeekNumber: number): OpResult<D> {
  const from = doc.weeks.findIndex((week) => week.weekNumber === fromWeekNumber);
  const to = doc.weeks.findIndex((week) => week.weekNumber === toWeekNumber);
  if (from === -1 || to === -1 || from === to) {
    return { ok: true, doc };
  }
  const weeks = [...doc.weeks];
  const [moved] = weeks.splice(from, 1);
  weeks.splice(to, 0, moved as TrainingTemplateWeek);
  return { ok: true, doc: withWeeks(doc, weeks) };
}

// --- Day column and week copy ------------------------------------------------------------------------------

/** How a copy treats the sessions already on its target: Replace drops them, Append (and plain copy) keeps them first. */
export type CopyMode = 'copy' | 'replace' | 'append';

export interface DayCopyResult<D extends WeeksDoc = TemplateDoc> {
  doc: D;
  /** Numbers of the weeks left out because the copy would pass 14 sessions in them. */
  skipped: number[];
  /** Numbers of the weeks left out because a touched day is past or holds a locked session. */
  locked?: number[];
}

function sessionsOnDay(week: TrainingTemplateWeek, dayOfWeek: number): TrainingSession[] {
  return dayOf(week, dayOfWeek)?.sessions ?? [];
}

/** A day that a weekday action may neither add to nor take from. */
function touchesLock(week: TrainingTemplateWeek, dayOfWeek: number, skips: LockSkips | undefined): boolean {
  return Boolean(skips?.day?.(week.weekNumber ?? 0, dayOfWeek)) || sessionsOnDay(week, dayOfWeek).some((session) => isLockedBy(skips, session));
}

/** Weeks a weekday move leaves as they are. */
export function weeksLockedForMove(doc: WeeksDoc, fromDay: number, toDay: number, skips?: LockSkips): number[] {
  const low = Math.min(fromDay, toDay);
  const span = Array.from({ length: Math.abs(toDay - fromDay) + 1 }, (_, index) => low + index);
  return fromDay === toDay ? [] : doc.weeks.filter((week) => span.some((day) => touchesLock(week, day, skips))).map((week) => week.weekNumber ?? 0);
}

/**
 * Moves a weekday to another position in every week: the weekday's sessions go to the target weekday and the weekdays
 * between shift by one, like {@link moveWeek}. Session counts per week do not change. Training days move the same
 * way, so the whole column (training or rest) travels.
 */
export function moveDay<D extends WeeksDoc>(doc: D, fromDay: number, toDay: number, skips?: LockSkips): OpResult<D> {
  if (fromDay === toDay || fromDay < 1 || toDay < 1 || fromDay > DAYS_IN_WEEK || toDay > DAYS_IN_WEEK) {
    return { ok: true, doc };
  }
  const locked = new Set(weeksLockedForMove(doc, fromDay, toDay, skips));
  // The training days are the whole plan's: they stay only when no week moves.
  if (locked.size === doc.weeks.length) {
    return { ok: true, doc };
  }
  const low = Math.min(fromDay, toDay);
  const high = Math.max(fromDay, toDay);
  let changed = false;
  const weeks = doc.weeks.map((week) => {
    const lists = Array.from({ length: DAYS_IN_WEEK }, (_, index) => sessionsOnDay(week, index + 1));
    const span = Array.from({ length: high - low + 1 }, (_, index) => dayOf(week, low + index));
    if (locked.has(week.weekNumber ?? 0) || (lists.slice(low - 1, high).every((list) => list.length === 0) && span.every((day) => !day?.note))) {
      return week;
    }
    changed = true;
    const [moved] = lists.splice(fromDay - 1, 1);
    lists.splice(toDay - 1, 0, moved ?? []);
    // A day's note travels with its sessions.
    const notes = Array.from({ length: DAYS_IN_WEEK }, (_, index) => dayOf(week, index + 1)?.note ?? undefined);
    const [movedNote] = notes.splice(fromDay - 1, 1);
    notes.splice(toDay - 1, 0, movedNote);
    return {
      ...week,
      days: (week.days ?? []).map((day) => ({
        ...day,
        note: notes[(day.dayOfWeek ?? 1) - 1],
        sessions: renumber(lists[(day.dayOfWeek ?? 1) - 1] ?? []),
      })),
    };
  });
  const trainingDays = doc.trainingDays.map((day) => movedPosition(day, fromDay, toDay)).sort((a, b) => a - b);
  const before = [...doc.trainingDays].sort((a, b) => a - b);
  const daysChanged = trainingDays.some((day, index) => day !== before[index]);
  if (!changed && !daysChanged) {
    return { ok: true, doc };
  }
  return { ok: true, doc: { ...doc, trainingDays, weeks: changed ? weeks : doc.weeks } };
}

/**
 * Where the item at `position` ends up when the item at `from` moves to `to` and the ones between shift by one, as
 * {@link moveDay} and {@link moveWeek} move weekdays and weeks.
 */
export function movedPosition(position: number, from: number, to: number): number {
  if (position === from) {
    return to;
  }
  if (from < to && position > from && position <= to) {
    return position - 1;
  }
  if (from > to && position >= to && position < from) {
    return position + 1;
  }
  return position;
}

/** The slide key of a day note in the week grid (`data-flip-key`). */
export function dayNoteFlipKey(weekNumber: number, dayOfWeek: number): string {
  return `day-note:${weekNumber}:${dayOfWeek}`;
}

/** The slide key of an empty cell's content (the "+" or the rest mark) in the week grid (`data-flip-key`). */
export function dayEmptyFlipKey(weekNumber: number, dayOfWeek: number): string {
  return `day-empty:${weekNumber}:${dayOfWeek}`;
}

/** The slide key of a week note strip in the week grid (`data-flip-key`). */
export function weekNoteFlipKey(weekNumber: number): string {
  return `week-note:${weekNumber}`;
}

/** True when the weekday holds a session in at least one week. */
export function dayHasSessions(doc: WeeksDoc, dayOfWeek: number): boolean {
  return doc.weeks.some((week) => sessionsOnDay(week, dayOfWeek).length > 0);
}

/**
 * Copies a weekday's sessions (fresh ids) onto another weekday in every week. Replace swaps the target's sessions for
 * the copies; Append (and `copy`) puts them after the target's. A week that would pass 14 sessions is left as it is and
 * reported in `skipped`.
 */
export function copyDay<D extends WeeksDoc>(
  doc: D,
  fromDay: number,
  toDay: number,
  mode: CopyMode,
  planFields: PlanFields = 'drop',
  skips?: LockSkips,
): DayCopyResult<D> {
  if (fromDay === toDay || fromDay < 1 || toDay < 1 || fromDay > DAYS_IN_WEEK || toDay > DAYS_IN_WEEK) {
    return { doc, skipped: [] };
  }
  const skipped: number[] = [];
  const locked: number[] = [];
  let changed = false;
  const weeks = doc.weeks.map((week) => {
    const source = sessionsOnDay(week, fromDay);
    const target = sessionsOnDay(week, toDay);
    const keep = mode === 'replace' ? [] : target;
    const targetNote = dayOf(week, toDay)?.note ?? undefined;
    const note = copiedNote(dayOf(week, fromDay)?.note ?? undefined, targetNote, mode);
    if (source.length === 0 && keep.length === target.length && note === targetNote) {
      return week;
    }
    if (touchesLock(week, toDay, skips)) {
      locked.push(week.weekNumber ?? 0);
      return week;
    }
    if (weekSessionCount(week) - target.length + keep.length + source.length > MAX_SESSIONS_PER_WEEK) {
      skipped.push(week.weekNumber ?? 0);
      return week;
    }
    changed = true;
    const added = source.map((session) => cloneSession(session, planFields));
    return {
      ...week,
      days: (week.days ?? []).map((day) => (day.dayOfWeek === toDay ? { ...day, note, sessions: renumber([...keep, ...added]) } : day)),
    };
  });
  return { doc: changed ? { ...doc, weeks } : doc, skipped, ...(locked.length > 0 && { locked }) };
}

/**
 * Copies a week onto another (fresh ids). Replace makes the target's days clones of the source's; Append puts each source
 * day's clones after the target day's own sessions and is refused when the target week would pass 14 sessions.
 */
export function copyWeek<D extends WeeksDoc>(
  doc: D,
  fromWeekNumber: number,
  toWeekNumber: number,
  mode: CopyMode,
  planFields: PlanFields = 'drop',
  skips?: LockSkips,
): OpResult<D> {
  const source = weekOf(doc, fromWeekNumber);
  const target = weekOf(doc, toWeekNumber);
  if (!source || !target || source === target) {
    return { ok: true, doc };
  }
  const isPast = (dayOfWeek: number) => Boolean(skips?.day?.(toWeekNumber, dayOfWeek));
  if ((target.days ?? []).every((day) => isPast(day.dayOfWeek ?? 0))) {
    return { ok: true, doc };
  }
  const append = mode !== 'replace';
  if (sessionCountAfterCopy(source, target, append, skips) > MAX_SESSIONS_PER_WEEK) {
    return { ok: false, reason: 'weekSessions' };
  }
  const copy = cloneWeek(source, planFields);
  const days = (target.days ?? []).map((day) => {
    if (isPast(day.dayOfWeek ?? 0)) {
      return day;
    }
    const incoming = sessionsOnDay(copy, day.dayOfWeek ?? 0);
    const note = copiedNote(dayOf(copy, day.dayOfWeek ?? 0)?.note ?? undefined, day.note ?? undefined, mode);
    const kept = append ? (day.sessions ?? []) : (day.sessions ?? []).filter((session) => isLockedBy(skips, session));
    return { ...day, note, sessions: kept.length > 0 ? renumber([...kept, ...incoming]) : incoming };
  });
  const note = copiedNote(source.note ?? undefined, target.note ?? undefined, mode);
  return { ok: true, doc: { ...doc, weeks: doc.weeks.map((week) => (week === target ? { ...week, note, days } : week)) } };
}

/** A copy's note: Replace takes the source's; Append (and `copy`) keeps the target's and fills it only when empty. */
function copiedNote(source: string | undefined, target: string | undefined, mode: CopyMode): string | undefined {
  if (mode === 'replace') {
    return source;
  }
  return target || source;
}

/** The target week's sessions after a copy: past days stay, an open day takes the source's beside what it keeps. */
function sessionCountAfterCopy(source: TrainingTemplateWeek, target: TrainingTemplateWeek, append: boolean, skips?: LockSkips): number {
  return (target.days ?? []).reduce((total, day) => {
    const dayOfWeek = day.dayOfWeek ?? 0;
    const existing = day.sessions ?? [];
    if (skips?.day?.(target.weekNumber ?? 0, dayOfWeek)) {
      return total + existing.length;
    }
    const kept = append ? existing : existing.filter((session) => isLockedBy(skips, session));
    return total + kept.length + sessionsOnDay(source, dayOfWeek).length;
  }, 0);
}

/** True when appending a week's sessions onto another would pass 14 in the target week. */
export function weekAppendExceedsCap(doc: WeeksDoc, fromWeekNumber: number, toWeekNumber: number, skips?: LockSkips): boolean {
  const source = weekOf(doc, fromWeekNumber);
  const target = weekOf(doc, toWeekNumber);
  return Boolean(source && target && sessionCountAfterCopy(source, target, true, skips) > MAX_SESSIONS_PER_WEEK);
}

// --- Notes -------------------------------------------------------------------------------------------------

/** Longest week or day note; the server refuses longer ones. */
export const MAX_NOTE_LENGTH = 500;

/** An empty note is stored as no note. */
function noteValue(note: string): string | undefined {
  return note.trim() === '' ? undefined : note;
}

/** Sets the note of a whole week. */
export function setWeekNote<D extends WeeksDoc>(doc: D, weekNumber: number, note: string): D {
  return { ...doc, weeks: doc.weeks.map((week) => (week.weekNumber === weekNumber ? { ...week, note: noteValue(note) } : week)) };
}

/** Sets the note of one day in one week. */
export function setDayNote<D extends WeeksDoc>(doc: D, weekNumber: number, dayOfWeek: number, note: string): D {
  return {
    ...doc,
    weeks: doc.weeks.map((week) =>
      week.weekNumber !== weekNumber
        ? week
        : { ...week, days: (week.days ?? []).map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, note: noteValue(note) } : day)) },
    ),
  };
}

/** Sets the same note on a weekday in every week; an empty note removes it from all of them. Past days keep theirs. */
export function setDayNoteInAllWeeks<D extends WeeksDoc>(doc: D, dayOfWeek: number, note: string, skips?: LockSkips): D {
  const value = noteValue(note);
  return {
    ...doc,
    weeks: doc.weeks.map((week) =>
      skips?.day?.(week.weekNumber ?? 0, dayOfWeek)
        ? week
        : { ...week, days: (week.days ?? []).map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, note: value } : day)) },
    ),
  };
}

/** The weekday's note when every week has the same one (else undefined), and how many weeks have one at all. */
export function weekdayNoteSummary(weeks: readonly TrainingTemplateWeek[], dayOfWeek: number): { shared: string | undefined; withNote: number } {
  const notes = weeks.map((week) => dayOf(week, dayOfWeek)?.note ?? undefined);
  const first = notes[0];
  const shared = first && notes.every((note) => note === first) ? first : undefined;
  return { shared, withNote: notes.filter(Boolean).length };
}

/** How many weeks would lose a different note of their own if the weekday got `note` in every week. */
export function weekdayNotesReplaced(weeks: readonly TrainingTemplateWeek[], dayOfWeek: number, note: string): number {
  const value = noteValue(note);
  return weeks.filter((week) => {
    const current = dayOf(week, dayOfWeek)?.note ?? undefined;
    return current !== undefined && current !== value;
  }).length;
}

/** The number of the first week with no session, or undefined. */
export function firstEmptyWeekNumber(doc: WeeksDoc): number | undefined {
  return doc.weeks.find((week) => weekSessionCount(week) === 0)?.weekNumber;
}

// --- Guard -------------------------------------------------------------------------------------------------

export interface TemplateIssue {
  messageKey: string;
  params?: Record<string, string | number>;
}

const KEY = 'trainingTemplates.editor.errors';

/** The paths of the rep ranges in a block's rows that the workout editor's rule refuses. */
export function repRangeIssuePaths(block: SessionBlock): string[] {
  return validateDraft(blockView(block))
    .filter((issue) => issue.path.startsWith('set:') && issue.path.endsWith(':repsMax'))
    .map((issue) => issue.path);
}

/** What the server's validator would refuse, so Save can say so before the request. */
export function validateDoc(doc: WeeksDoc, planFields: PlanFields = 'drop'): TemplateIssue[] {
  const issues: TemplateIssue[] = [];
  if (doc.name.trim() === '') {
    issues.push({ messageKey: `${KEY}.nameRequired` });
  }
  if (doc.weeks.length < 1 || doc.weeks.length > MAX_WEEKS) {
    issues.push({ messageKey: `${KEY}.weeks`, params: { max: MAX_WEEKS } });
  }
  if (new Set(doc.weeks.map((week) => week.weekNumber)).size !== doc.weeks.length) {
    issues.push({ messageKey: `${KEY}.weekNumbers` });
  }
  for (const week of doc.weeks) {
    const number = week.weekNumber ?? 0;
    const days = week.days ?? [];
    if (days.length > DAYS_IN_WEEK || new Set(days.map((day) => day.dayOfWeek)).size !== days.length) {
      issues.push({ messageKey: `${KEY}.days`, params: { week: number } });
    }
    if (weekSessionCount(week) > MAX_SESSIONS_PER_WEEK) {
      issues.push({ messageKey: `${KEY}.weekSessions`, params: { week: number, max: MAX_SESSIONS_PER_WEEK } });
    }
    if ([week.note, ...days.map((day) => day.note)].some((note) => (note ?? '').length > MAX_NOTE_LENGTH)) {
      issues.push({ messageKey: `${KEY}.noteLength`, params: { week: number, max: MAX_NOTE_LENGTH } });
    }
    for (const session of days.flatMap((day) => day.sessions ?? [])) {
      const params = { week: number, name: session.name ?? '' };
      const workouts = session.workouts ?? [];
      const standalone = session.standaloneExercises ?? [];
      if ((session.name ?? '').trim() === '' || (session.name ?? '').length > MAX_SESSION_NAME_LENGTH) {
        issues.push({ messageKey: `${KEY}.sessionName`, params: { week: number, max: MAX_SESSION_NAME_LENGTH } });
      }
      if (workouts.length === 0 && standalone.length === 0) {
        issues.push({ messageKey: `${KEY}.sessionEmpty`, params });
      }
      if (workouts.length > MAX_WORKOUTS_PER_SESSION) {
        issues.push({ messageKey: `${KEY}.sessionWorkouts`, params: { ...params, max: MAX_WORKOUTS_PER_SESSION } });
      }
      if (workouts.some((workout) => (workout.exercises?.length ?? 0) > MAX_EXERCISES_PER_WORKOUT)) {
        issues.push({ messageKey: `${KEY}.workoutExercises`, params: { ...params, max: MAX_EXERCISES_PER_WORKOUT } });
      }
      // Ranges are only sent when kept; the server refuses one without reps or not going up.
      if (planFields === 'keep' && sessionBlocks(session, 'keep').some((block) => repRangeIssuePaths(block).length > 0)) {
        issues.push({ messageKey: `${KEY}.repRange`, params });
      }
      const orders = [...workouts.map((workout) => workout.order ?? 0), ...standalone.map((exercise) => exercise.order ?? 0)];
      if (new Set(orders).size !== orders.length) {
        issues.push({ messageKey: `${KEY}.sessionOrder`, params });
      }
    }
  }
  return issues;
}

// --- Saving ------------------------------------------------------------------------------------------------

function setRequest(set: NonNullable<SessionExercise['sets']>[number]): TemplateExerciseSetRequest {
  return {
    setNumber: set.setNumber,
    type: set.type,
    reps: set.reps ?? undefined,
    weightKg: set.weightKg ?? undefined,
    durationSeconds: set.durationSeconds ?? undefined,
    rpe: set.rpe ?? undefined,
    distanceMeters: set.distanceMeters ?? undefined,
    restSeconds: set.restSeconds ?? undefined,
  };
}

function exerciseRequest(exercise: SessionExercise): TemplateSessionExerciseRequest {
  return {
    exerciseId: exercise.exerciseId,
    exerciseExternalId: exercise.exerciseExternalId,
    exerciseName: exercise.exerciseName,
    order: exercise.order,
    notes: exercise.notes ?? undefined,
    restSeconds: exercise.restSeconds ?? undefined,
    movementType: exercise.movementType,
    format: exercise.format ?? undefined,
    formatConfig: (exercise.formatConfig as WodConfig | null | undefined) ?? undefined,
    sets: (exercise.sets ?? []).map(setRequest),
  };
}

function workoutRequest(workout: TrainingWorkout): TemplateWorkoutRequest {
  return {
    workoutId: workout.workoutId,
    order: workout.order,
    name: workout.name,
    format: workout.format ?? undefined,
    formatConfig: workout.formatConfig ?? undefined,
    notes: workout.notes ?? undefined,
    exercises: (workout.exercises ?? []).map(exerciseRequest),
  };
}

function sessionRequest(session: TrainingSession): TemplateSessionRequest {
  return {
    sessionId: session.sessionId,
    name: session.name,
    order: session.order,
    notes: session.notes ?? undefined,
    format: session.format ?? undefined,
    formatConfig: session.formatConfig ?? undefined,
    sourceSessionTemplateId: session.sourceSessionTemplateId ?? undefined,
    workouts: (session.workouts ?? []).map(workoutRequest),
    // `allExercises` is computed on the server and has no member on the request: it is never sent.
    standaloneExercises: (session.standaloneExercises ?? []).map(exerciseRequest),
  };
}

/** A set of a client plan's update: unlike a template's, it keeps the upper bound of a rep range. */
function planSetRequest(set: NonNullable<SessionExercise['sets']>[number]): UpdateExerciseSetRequest {
  return { ...setRequest(set), repsMax: set.repsMax ?? undefined };
}

function planExerciseRequest(exercise: SessionExercise): UpdateSessionExerciseRequest {
  return {
    ...exerciseRequest(exercise),
    slots: exercise.slots ?? undefined,
    supersetGroup: exercise.supersetGroup ?? undefined,
    goal: exercise.goal ?? undefined,
    sets: (exercise.sets ?? []).map(planSetRequest),
  };
}

/** A session of a client plan's update, with the fields a template refuses. The plan adds `dayOfWeek`. */
export function planSessionRequest(session: TrainingSession): Omit<UpdateSessionRequest, 'dayOfWeek'> {
  return {
    ...sessionRequest(session),
    workouts: (session.workouts ?? []).map((workout) => ({ ...workoutRequest(workout), exercises: (workout.exercises ?? []).map(planExerciseRequest) })),
    standaloneExercises: (session.standaloneExercises ?? []).map(planExerciseRequest),
  };
}

/** The PUT body. It replaces everything, so the template's info and training days go with the weeks. */
export function buildUpdateRequest(doc: TemplateDoc, version: number): UpdateTrainingPlanTemplateRequest {
  const weeks: TrainingPlanTemplateWeekRequest[] = doc.weeks.map((week) => ({
    weekNumber: week.weekNumber,
    note: week.note ?? undefined,
    days: (week.days ?? []).map(
      (day): TrainingPlanTemplateDayRequest => ({
        dayOfWeek: day.dayOfWeek,
        note: day.note ?? undefined,
        sessions: (day.sessions ?? []).map(sessionRequest),
      }),
    ),
  }));
  return {
    name: doc.name.trim(),
    description: doc.description.trim() === '' ? undefined : doc.description,
    goal: doc.goal,
    difficulty: doc.difficulty,
    trainingDays: [...doc.trainingDays],
    weeks,
    version,
  };
}

// --- Undo / redo -------------------------------------------------------------------------------------------

export interface EditorState<D extends WeeksDoc = TemplateDoc> {
  doc: D;
  past: D[];
  future: D[];
  baselineSignature: string;
  /** The key of the last edit, so a run of edits with the same key is one undo step. */
  coalesceKey: string | null;
}

export type EditorAction<D extends WeeksDoc = TemplateDoc> =
  | { type: 'edit'; update: (doc: D) => D; coalesceKey: string | null }
  /** `pin` keeps what may no longer change while going back or forth. */
  | { type: 'undo'; pin?: (current: D, target: D) => D }
  | { type: 'redo'; pin?: (current: D, target: D) => D }
  | { type: 'saved'; baseline: D; sent: D }
  /** Goes back to `to`, an earlier document still on the undo stack, as if the steps after it never happened. */
  | { type: 'rollback'; to: D; fallback: (doc: D) => D; pin?: (current: D, target: D) => D };

export function initialState<D extends WeeksDoc>(doc: D): EditorState<D> {
  return { doc, past: [], future: [], baselineSignature: docSignature(doc), coalesceKey: null };
}

type WeekDays = TrainingTemplateWeek['days'];

// A save swaps in the server's copy, whose day lists are new objects; this remembers which week each one continues.
const weekOrigins = new WeakMap<object, WeekDays>();

/** What tells a week apart while it is renumbered or saved: the day list it started with. */
export function weekIdentity(week: TrainingTemplateWeek): WeekDays {
  return (week.days && weekOrigins.get(week.days)) ?? week.days;
}

/** `saved` is `sent` as the server returned it, so its weeks are the same ones, matched by number. */
function carryWeekIdentity(sent: WeeksDoc, saved: WeeksDoc): void {
  for (const week of saved.weeks) {
    const before = sent.weeks.find((candidate) => candidate.weekNumber === week.weekNumber);
    const origin = before && weekIdentity(before);
    if (week.days && origin) {
      weekOrigins.set(week.days, origin);
    }
  }
}

export function editorReducer<D extends WeeksDoc>(state: EditorState<D>, action: EditorAction<D>): EditorState<D> {
  switch (action.type) {
    case 'edit': {
      const next = action.update(state.doc);
      if (next === state.doc) {
        return state;
      }
      const merge = action.coalesceKey !== null && action.coalesceKey === state.coalesceKey && state.past.length > 0;
      const past = merge ? state.past : [...state.past, state.doc].slice(-MAX_UNDO_STEPS);
      return { ...state, doc: next, past, future: [], coalesceKey: action.coalesceKey };
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      return previous
        ? { ...state, doc: action.pin ? action.pin(state.doc, previous) : previous, past: state.past.slice(0, -1), future: [state.doc, ...state.future], coalesceKey: null }
        : state;
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      return next
        ? { ...state, doc: action.pin ? action.pin(state.doc, next) : next, past: [...state.past, state.doc], future: rest, coalesceKey: null }
        : state;
    }
    case 'rollback': {
      const index = state.past.lastIndexOf(action.to);
      if (index === -1) {
        // The step fell off the capped stack: undo the change as an ordinary edit instead.
        const next = action.fallback(state.doc);
        return next === state.doc ? state : { ...state, doc: next, past: [...state.past, state.doc].slice(-MAX_UNDO_STEPS), future: [], coalesceKey: null };
      }
      return { ...state, doc: action.pin ? action.pin(state.doc, action.to) : action.to, past: state.past.slice(0, index), future: [], coalesceKey: null };
    }
    case 'saved':
      carryWeekIdentity(action.sent, action.baseline);
      // The server's copy is the new baseline; edits made while the save was in flight stay as unsaved changes.
      return {
        ...state,
        baselineSignature: docSignature(action.baseline),
        doc: docSignature(state.doc) === docSignature(action.sent) ? action.baseline : state.doc,
      };
  }
}

// --- Template info -----------------------------------------------------------------------------------------

/** The week the Template info load card describes: the week the editor shows, else the first week. */
export function infoWeek(doc: WeeksDoc, weekNumber: number | null): TrainingTemplateWeek | undefined {
  return (weekNumber !== null && doc.weeks.find((week) => week.weekNumber === weekNumber)) || doc.weeks[0];
}

/** How many days of a week hold at least one session. */
export function weekDayCount(week: TrainingTemplateWeek): number {
  return (week.days ?? []).filter((day) => (day.sessions?.length ?? 0) > 0).length;
}

/** The rounded minutes per session across a week, or undefined when the week has no session. */
export function weekAverageMinutes(week: TrainingTemplateWeek): number | undefined {
  const count = weekSessionCount(week);
  return count === 0 ? undefined : Math.round(weekLoad(week) / count);
}

/** The distinct main muscles a week trains, in first-seen order, from the server's per-exercise muscle map. */
export function weekBodyParts(week: TrainingTemplateWeek, bodyParts: Record<string, MuscleGroup[]> | undefined): MuscleGroup[] {
  const seen: MuscleGroup[] = [];
  for (const day of week.days ?? []) {
    for (const session of day.sessions ?? []) {
      const exercises = [...(session.workouts ?? []).flatMap((workout) => workout.exercises ?? []), ...(session.standaloneExercises ?? [])];
      for (const exercise of exercises) {
        for (const muscle of bodyParts?.[exercise.exerciseExternalId ?? ''] ?? []) {
          if (!seen.includes(muscle)) {
            seen.push(muscle);
          }
        }
      }
    }
  }
  return seen;
}

/** The document with one weekday switched on or off in the training days (kept sorted Monday to Sunday). */
export function toggleTrainingDay<D extends WeeksDoc>(doc: D, dayOfWeek: number): D {
  const next = doc.trainingDays.includes(dayOfWeek) ? doc.trainingDays.filter((day) => day !== dayOfWeek) : [...doc.trainingDays, dayOfWeek];
  return { ...doc, trainingDays: next.sort((a, b) => a - b) };
}
