/**
 * What the coach may still change in a client's plan, and what the client did. Built from the loaded plan (the stored
 * copy) and pure: the editor compares its document against it, the way the server compares a save.
 */
import {
  SessionEditLockState,
  SessionResultStatus,
  WeekStatus,
  type GetTrainingPlanResponse,
  type SessionExecutionDto,
  type SessionExercise,
  type TrainingDay,
  type TrainingSession,
  type TrainingTemplateWeek,
  type WodConfig,
} from '@/api/generated';
import { docFromPlan, isClosedTrainingPlan, type ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { DAYS_IN_WEEK, dayOf, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

const DAY_MS = 24 * 60 * 60 * 1000;

export type LockReason = 'Started' | 'Finished' | 'DayPassed' | 'Closed';
export type SessionStatus = 'done' | 'partly' | 'missed';

export interface SessionFacts {
  locked: boolean;
  reason: LockReason | undefined;
  status: SessionStatus | undefined;
  execution: SessionExecutionDto | undefined;
}

export interface TrainingLockModel {
  /** Today in the client's time zone, `YYYY-MM-DD`. */
  today: string | undefined;
  stored: ClientPlanDoc;
  /** Calendar date of a slot, or undefined without a start date. */
  date: (weekNumber: number, dayOfWeek: number) => string | undefined;
  isPast: (weekNumber: number, dayOfWeek: number) => boolean;
  isToday: (weekNumber: number, dayOfWeek: number) => boolean;
  /** Locked on the server's copy: started, finished, or on a day that has passed. */
  isLockedSession: (sessionId: string) => boolean;
  session: (sessionId: string) => SessionFacts;
  /** The week holding today, if the plan is running. */
  currentWeek: number | undefined;
  /** Whether anything at all is locked. */
  hasLocks: boolean;
}

interface Place {
  weekNumber: number;
  dayOfWeek: number;
  session: TrainingSession;
}

function placesOf(doc: WeeksDoc): Map<string, Place> {
  const places = new Map<string, Place>();
  for (const week of doc.weeks) {
    for (const day of week.days ?? []) {
      for (const session of day.sessions ?? []) {
        places.set(session.sessionId ?? '', { weekNumber: week.weekNumber ?? 0, dayOfWeek: day.dayOfWeek ?? 0, session });
      }
    }
  }
  return places;
}

export function buildLockModel(plan: GetTrainingPlanResponse): TrainingLockModel {
  const stored = docFromPlan(plan);
  const today = plan.clientToday?.slice(0, 10);
  const start = stored.startDate ? Date.parse(`${stored.startDate.slice(0, 10)}T00:00:00Z`) : NaN;
  const date = (weekNumber: number, dayOfWeek: number) =>
    Number.isNaN(start) ? undefined : new Date(start + ((weekNumber - 1) * DAYS_IN_WEEK + dayOfWeek - 1) * DAY_MS).toISOString().slice(0, 10);
  const isPast = (weekNumber: number, dayOfWeek: number) => {
    const iso = date(weekNumber, dayOfWeek);
    return iso !== undefined && today !== undefined && iso < today;
  };
  const isToday = (weekNumber: number, dayOfWeek: number) => today !== undefined && date(weekNumber, dayOfWeek) === today;

  // Nothing in a finished or archived plan can change.
  const closed = isClosedTrainingPlan(plan);
  const places = placesOf(stored);
  const locks = new Map((plan.sessionLocks ?? []).map((lock) => [lock.sessionId ?? '', lock]));
  const executions = new Map((plan.sessionExecutions ?? []).map((execution) => [execution.sessionId ?? '', execution]));
  const published = new Set((plan.weeks ?? []).filter((week) => week.status === WeekStatus.Published).map((week) => week.weekNumber ?? 0));

  function session(sessionId: string): SessionFacts {
    const place = places.get(sessionId);
    const past = place !== undefined && isPast(place.weekNumber, place.dayOfWeek);
    const lock = locks.get(sessionId);
    const execution = executions.get(sessionId);
    const locked = closed || Boolean(lock?.isLocked) || past;
    const lockState = lock?.lockState;
    let reason: LockReason | undefined;
    if (closed) {
      reason = 'Closed';
    } else if (locked) {
      reason = lockState && lockState !== SessionEditLockState.Open ? lockState : 'DayPassed';
    }
    let status: SessionStatus | undefined;
    if (execution?.status === SessionResultStatus.Done) {
      status = 'done';
    } else if (execution?.status === SessionResultStatus.PartlyDone) {
      status = 'partly';
    } else if (past && place && published.has(place.weekNumber)) {
      status = 'missed';
    }
    return { locked, reason, status, execution };
  }

  const isLockedSession = (sessionId: string) => session(sessionId).locked;
  const currentWeek = stored.weeks.find((week) =>
    Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1).some((day) => isToday(week.weekNumber ?? 0, day)),
  )?.weekNumber;
  const hasLocks = [...places.keys()].some(isLockedSession) || stored.weeks.some((week) => isPast(week.weekNumber ?? 0, 1));

  return { today, stored, date, isPast, isToday, isLockedSession, session, currentWeek, hasLocks };
}

// --- Comparing like the server ------------------------------------------------------------------------------

/** Blank is no text; anything else is compared trimmed. */
function text(value: string | null | undefined): string | null {
  return value && value.trim() !== '' ? value.trim() : null;
}

function byOrder<T extends { order?: number }>(items: readonly T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function config(value: WodConfig | null | undefined) {
  return value
    ? [value.timeCapSeconds, value.intervalSeconds, value.totalRounds, value.workSeconds, value.restSeconds, value.scoring, value.restBetweenRoundsSeconds].map(
        (field) => field ?? null,
      )
    : null;
}

function exerciseContent(exercise: SessionExercise) {
  return [
    exercise.exerciseExternalId,
    exercise.exerciseName,
    text(exercise.notes),
    exercise.restSeconds ?? null,
    exercise.movementType ?? null,
    exercise.format ?? null,
    config(exercise.formatConfig),
    [...(exercise.slots ?? [])].sort(),
    exercise.supersetGroup ?? null,
    text(exercise.goal),
    [...(exercise.sets ?? [])]
      .sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0))
      .map((set) =>
        [set.setNumber, set.type, set.reps, set.repsMax, set.weightKg, set.durationSeconds, set.rpe, set.distanceMeters, set.restSeconds].map(
          (field) => field ?? null,
        ),
      ),
  ];
}

/**
 * A session's content as the server's lock check sees it: its slot, instance ids, source template and order numbers
 * do not count, only the sequence the orders give.
 */
export function sessionContent(session: TrainingSession): string {
  const blocks = [
    ...(session.workouts ?? []).map((workout) => ({ order: workout.order ?? 0, isWorkout: true })),
    ...(session.standaloneExercises ?? []).map((exercise) => ({ order: exercise.order ?? 0, isWorkout: false })),
  ].sort((a, b) => a.order - b.order);
  return JSON.stringify([
    session.name ?? '',
    text(session.notes),
    session.format ?? null,
    config(session.formatConfig),
    blocks.map((block) => block.isWorkout),
    byOrder(session.workouts).map((workout) => [
      text(workout.name),
      workout.format ?? null,
      text(workout.notes),
      config(workout.formatConfig),
      byOrder(workout.exercises).map(exerciseContent),
    ]),
    byOrder(session.standaloneExercises).map(exerciseContent),
  ]);
}

// --- Conflicts ----------------------------------------------------------------------------------------------

/** One thing a document changes that the server would refuse. */
export interface LockConflict {
  key: string;
  kind: 'session' | 'order' | 'note';
  sessionId?: string;
  weekNumber: number;
  dayOfWeek: number;
  /** What the document holds for this item. */
  state: string;
}

interface DocIndex {
  doc: WeeksDoc;
  places: Map<string, Place>;
}

const indexOf = (doc: WeeksDoc): DocIndex => ({ doc, places: placesOf(doc) });

function dayAt(doc: WeeksDoc, weekNumber: number, dayOfWeek: number): TrainingDay | undefined {
  const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  return week && dayOf(week, dayOfWeek);
}

function itemState(model: TrainingLockModel, stored: DocIndex, index: DocIndex, key: string): string {
  const [kind, first = '', second = ''] = key.split('|');
  if (kind === 'session') {
    const place = index.places.get(first);
    // A session the server does not hold locked only matters once it sits on a past day.
    if (!model.isLockedSession(first) && !(place && model.isPast(place.weekNumber, place.dayOfWeek))) {
      return 'open';
    }
    return place ? `${place.weekNumber}:${place.dayOfWeek}:${sessionContent(place.session)}` : 'absent';
  }
  const day = dayAt(index.doc, Number(first), Number(second));
  if (kind === 'note') {
    return JSON.stringify(text(day?.note));
  }
  const storedIds = new Set((dayAt(stored.doc, Number(first), Number(second))?.sessions ?? []).map((session) => session.sessionId));
  return JSON.stringify((day?.sessions ?? []).map((session) => session.sessionId).filter((id) => storedIds.has(id)));
}

function conflictsOf(model: TrainingLockModel, stored: DocIndex, index: DocIndex): LockConflict[] {
  const conflicts: LockConflict[] = [];
  const add = (kind: LockConflict['kind'], key: string, weekNumber: number, dayOfWeek: number, sessionId?: string) =>
    conflicts.push({ kind, key, weekNumber, dayOfWeek, sessionId, state: itemState(model, stored, index, key) });
  const reported = new Set<string>();

  // Stored locked sessions that are gone, moved or changed.
  for (const [sessionId, place] of stored.places) {
    const key = `session|${sessionId}`;
    if (model.isLockedSession(sessionId) && itemState(model, stored, index, key) !== itemState(model, stored, stored, key)) {
      add('session', key, place.weekNumber, place.dayOfWeek, sessionId);
      reported.add(sessionId);
    }
  }
  // Any other session put on a past day.
  for (const [sessionId, place] of index.places) {
    if (!model.isLockedSession(sessionId) && model.isPast(place.weekNumber, place.dayOfWeek)) {
      add('session', `session|${sessionId}`, place.weekNumber, place.dayOfWeek, sessionId);
      reported.add(sessionId);
    }
  }
  // Past days: the order of what the server holds there, and the note.
  const weekNumbers = new Set([...stored.doc.weeks, ...index.doc.weeks].map((week) => week.weekNumber ?? 0));
  for (const weekNumber of weekNumbers) {
    for (let dayOfWeek = 1; dayOfWeek <= DAYS_IN_WEEK; dayOfWeek += 1) {
      if (!model.isPast(weekNumber, dayOfWeek)) {
        continue;
      }
      const order = JSON.parse(itemState(model, stored, index, `order|${weekNumber}|${dayOfWeek}`)) as string[];
      const expected = (dayAt(stored.doc, weekNumber, dayOfWeek)?.sessions ?? [])
        .map((session) => session.sessionId ?? '')
        .filter((id) => order.includes(id));
      if (order.join() !== expected.join() && !order.some((id) => reported.has(id))) {
        add('order', `order|${weekNumber}|${dayOfWeek}`, weekNumber, dayOfWeek);
      }
      const noteKey = `note|${weekNumber}|${dayOfWeek}`;
      if (itemState(model, stored, index, noteKey) !== itemState(model, stored, stored, noteKey)) {
        add('note', noteKey, weekNumber, dayOfWeek);
      }
    }
  }
  return conflicts;
}

/** Every change in `doc` the server would refuse, compared with its stored copy. */
export function findLockConflicts(model: TrainingLockModel, doc: WeeksDoc): LockConflict[] {
  return conflictsOf(model, indexOf(model.stored), indexOf(doc));
}

/**
 * Whether the step from `before` to `after` touches something locked. A locked item may stay as it is, or go back to
 * what the server holds.
 */
export function breaksLocks(model: TrainingLockModel, before: WeeksDoc, after: WeeksDoc): boolean {
  const stored = indexOf(model.stored);
  const previous = indexOf(before);
  return conflictsOf(model, stored, indexOf(after)).some((conflict) => itemState(model, stored, previous, conflict.key) !== conflict.state);
}

/** Weeks holding a past day or a locked session: their number must not pass to other content. */
export function frozenWeeks(model: TrainingLockModel, doc: WeeksDoc): Set<number> {
  const frozen = new Set<number>();
  for (const [sessionId, place] of [...placesOf(model.stored), ...placesOf(doc)]) {
    if (model.isLockedSession(sessionId)) {
      frozen.add(place.weekNumber);
    }
  }
  for (const week of doc.weeks) {
    if (model.isPast(week.weekNumber ?? 0, 1)) {
      frozen.add(week.weekNumber ?? 0);
    }
  }
  return frozen;
}

/** Whether going from `before` to `after` renumbers or removes a frozen week. */
export function changesFrozenWeek(model: TrainingLockModel, before: WeeksDoc, after: WeeksDoc): boolean {
  return changesPublishedWeek(before, after, frozenWeeks(model, before));
}

/** Whether `doc` still changes a session, or without one a day's note or sessions, from the stored copy. */
export function differsFromStored(model: TrainingLockModel, doc: WeeksDoc, sessionId: string | undefined, weekNumber: number, dayOfWeek: number): boolean {
  const of = (source: WeeksDoc) => {
    if (sessionId) {
      const place = placesOf(source).get(sessionId);
      return place ? `${place.weekNumber}:${place.dayOfWeek}:${sessionContent(place.session)}` : 'absent';
    }
    const day = dayAt(source, weekNumber, dayOfWeek);
    return JSON.stringify([text(day?.note), (day?.sessions ?? []).map((session) => session.sessionId)]);
  };
  return of(doc) !== of(model.stored);
}

// --- Pinning (undo and redo) --------------------------------------------------------------------------------

function renumbered(sessions: TrainingSession[]): TrainingSession[] {
  return sessions.map((session, index) => (session.order === index + 1 ? session : { ...session, order: index + 1 }));
}

/**
 * `target` (an undo or redo snapshot) with every past day and locked session kept as `current` has them. Each session
 * ends up at most once, the kept place winning; one that keeping would drop stays where `current` has it.
 */
export function pinLocked<D extends WeeksDoc>(model: TrainingLockModel, current: D, target: D): D {
  const currentPlaces = placesOf(current);
  const targetPlaces = placesOf(target);
  const stored = indexOf(model.stored);
  const targetIndex = indexOf(target);
  const onPastDay = new Set<string>();
  const lockedElsewhere: [string, Place][] = [];
  for (const [sessionId, place] of currentPlaces) {
    if (model.isPast(place.weekNumber, place.dayOfWeek)) {
      onPastDay.add(sessionId);
    } else if (model.isLockedSession(sessionId)) {
      lockedElsewhere.push([sessionId, place]);
    }
  }
  const pinned = new Set(lockedElsewhere.map(([sessionId]) => sessionId));

  const keeps = (session: TrainingSession) => {
    const sessionId = session.sessionId ?? '';
    if (pinned.has(sessionId) || onPastDay.has(sessionId)) {
      return false;
    }
    // Locked and gone from the current document: only the server's own copy may come back.
    if (model.isLockedSession(sessionId) && !currentPlaces.has(sessionId)) {
      const key = `session|${sessionId}`;
      return itemState(model, stored, targetIndex, key) === itemState(model, stored, stored, key);
    }
    return true;
  };

  const days = new Map<string, { sessions: TrainingSession[]; note: string | undefined }>();
  const slot = (weekNumber: number, dayOfWeek: number) => `${weekNumber}:${dayOfWeek}`;
  for (const week of target.weeks) {
    const weekNumber = week.weekNumber ?? 0;
    for (const day of week.days ?? []) {
      const dayOfWeek = day.dayOfWeek ?? 0;
      const past = model.isPast(weekNumber, dayOfWeek);
      const now = past ? dayAt(current, weekNumber, dayOfWeek) : undefined;
      days.set(slot(weekNumber, dayOfWeek), {
        sessions: now ? [...(now.sessions ?? [])] : (day.sessions ?? []).filter(keeps),
        note: (now ? now.note : day.note) ?? undefined,
      });
    }
  }

  function putBack(place: Place) {
    const found = days.get(slot(place.weekNumber, place.dayOfWeek));
    if (!found) {
      return;
    }
    const index = (dayAt(current, place.weekNumber, place.dayOfWeek)?.sessions ?? []).findIndex(
      (session) => session.sessionId === place.session.sessionId,
    );
    found.sessions.splice(Math.min(index, found.sessions.length), 0, place.session);
  }
  lockedElsewhere.forEach(([, place]) => putBack(place));
  const placed = new Set([...days.values()].flatMap((day) => day.sessions.map((session) => session.sessionId ?? '')));
  for (const [sessionId, place] of currentPlaces) {
    if (targetPlaces.has(sessionId) && !placed.has(sessionId)) {
      putBack(place);
    }
  }

  // Unchanged days and weeks stay the same objects, so weeks keep their identity.
  const weeks = target.weeks.map((week): TrainingTemplateWeek => {
    let changed = false;
    const next = (week.days ?? []).map((day) => {
      const kept = days.get(slot(week.weekNumber ?? 0, day.dayOfWeek ?? 0));
      const sessions = day.sessions ?? [];
      if (
        !kept ||
        (kept.note === (day.note ?? undefined) && kept.sessions.length === sessions.length && kept.sessions.every((session, index) => session === sessions[index]))
      ) {
        return day;
      }
      changed = true;
      return { ...day, note: kept.note, sessions: renumbered(kept.sessions) };
    });
    return changed ? { ...week, days: next } : week;
  });
  return weeks.every((week, index) => week === target.weeks[index]) ? target : { ...target, weeks };
}

// --- Restoring ----------------------------------------------------------------------------------------------

function withDay<D extends WeeksDoc>(doc: D, weekNumber: number, dayOfWeek: number, change: (day: TrainingDay) => TrainingDay): D {
  return {
    ...doc,
    weeks: doc.weeks.map((week) =>
      week.weekNumber === weekNumber ? { ...week, days: (week.days ?? []).map((day) => (day.dayOfWeek === dayOfWeek ? change(day) : day)) } : week,
    ),
  };
}

function without<D extends WeeksDoc>(doc: D, sessionId: string): D {
  const place = placesOf(doc).get(sessionId);
  return place
    ? withDay(doc, place.weekNumber, place.dayOfWeek, (day) => ({
        ...day,
        sessions: renumbered((day.sessions ?? []).filter((session) => session.sessionId !== sessionId)),
      }))
    : doc;
}

/**
 * `doc` with one refused item put back as the server holds it, or removed when the server never had it. Undefined
 * when the week it belongs to is no longer in the document.
 */
export function restoreConflict<D extends WeeksDoc>(model: TrainingLockModel, doc: D, conflict: LockConflict): D | undefined {
  const { kind, sessionId = '' } = conflict;
  const stored = placesOf(model.stored).get(sessionId);
  if (kind === 'session' && !stored) {
    return without(doc, sessionId);
  }
  // A session goes back to its stored slot, which is not the one a refusal names for a moved session.
  const { weekNumber, dayOfWeek } = kind === 'session' && stored ? stored : conflict;
  if (!dayAt(doc, weekNumber, dayOfWeek)) {
    return undefined;
  }
  const storedDay = dayAt(model.stored, weekNumber, dayOfWeek);
  if (kind === 'note') {
    return withDay(doc, weekNumber, dayOfWeek, (day) => ({ ...day, note: storedDay?.note }));
  }
  if (kind === 'order') {
    const rank = new Map((storedDay?.sessions ?? []).map((session, index) => [session.sessionId, index]));
    return withDay(doc, weekNumber, dayOfWeek, (day) => ({
      ...day,
      sessions: renumbered([...(day.sessions ?? [])].sort((a, b) => (rank.get(a.sessionId) ?? Infinity) - (rank.get(b.sessionId) ?? Infinity))),
    }));
  }
  // A locked session comes back as stored; an open one keeps the coach's changes and only goes back to its slot.
  const current = placesOf(doc).get(sessionId)?.session;
  const session = model.isLockedSession(sessionId) || !current ? stored!.session : current;
  const index = (storedDay?.sessions ?? []).findIndex((candidate) => candidate.sessionId === sessionId);
  return withDay(without(doc, sessionId), weekNumber, dayOfWeek, (day) => {
    const sessions = [...(day.sessions ?? [])];
    sessions.splice(Math.min(index, sessions.length), 0, session);
    return { ...day, sessions: renumbered(sessions) };
  });
}

/** One status for a day: all done or all missed as such, any other mix is partly done. Upcoming sessions don't count. */
export function daySummary(statuses: readonly (SessionStatus | undefined)[]): SessionStatus | undefined {
  const known = statuses.filter((status) => status !== undefined);
  if (known.length === 0) {
    return undefined;
  }
  return known.every((status) => status === known[0]) ? known[0] : 'partly';
}
