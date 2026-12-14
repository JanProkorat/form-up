import type { SFSymbol } from 'expo-symbols';

import { WorkoutFormat } from '@/api/generated';
import type {
  ExerciseDto,
  ExerciseSet,
  GetFullTrainingPlanResponse,
  SessionDto,
  SessionExercise,
  SetDto,
  TrainingSession,
  TrainingWorkout,
  WeekDto,
  WodConfig,
  WorkoutDto,
} from '@/api/generated';
import type { Colors } from '@/theme';

/** What an exercise's sets are counted in. */
export type Measure = 'reps' | 'seconds' | 'meters';

export type PlannedSet = {
  setNumber: number;
  reps?: number;
  weightKg?: number;
  durationSeconds?: number;
  distanceMeters?: number;
  restSeconds?: number;
};

export type PlannedExercise = {
  /** Instance id inside the session. */
  id: string;
  externalId: string;
  name: string;
  order: number;
  restSeconds?: number;
  measure: Measure;
  sets: PlannedSet[];
};

export type PlannedWorkout = {
  id: string;
  order: number;
  name: string;
  format: WorkoutFormat;
  config?: WodConfig;
  notes?: string;
  exercises: PlannedExercise[];
};

export type LockState = 'Stable' | 'Editing' | 'Live';

/** One session in the shape both the today call and the full plan are reduced to. */
export type PlannedSession = {
  id: string;
  name: string;
  notes?: string;
  order: number;
  /** 1 = Monday; unknown for a session read from the today call. */
  dayOfWeek?: number;
  /** The server's estimate; absent while the backend has none. */
  durationMinutes?: number;
  lock: LockState;
  done: boolean;
  workouts: PlannedWorkout[];
  standalone: PlannedExercise[];
};

/** A workout or a standalone exercise, in the one order they share inside a session. */
export type Block =
  | { kind: 'workout'; order: number; workout: PlannedWorkout }
  | { kind: 'exercise'; order: number; exercise: PlannedExercise };

const FORMATS = Object.values(WorkoutFormat);

/** The format a server string names; unknown or missing is Standard. The API spells some as "Amrap"/"Emom". */
export function parseFormat(value: string | undefined): WorkoutFormat {
  const lower = value?.toLowerCase();
  return FORMATS.find((format) => format.toLowerCase() === lower) ?? WorkoutFormat.Standard;
}

const measureOf = (movementType: string | undefined): Measure =>
  movementType === 'Time' ? 'seconds' : movementType === 'Distance' ? 'meters' : 'reps';

const toLock = (value: string | undefined): LockState =>
  value === 'Editing' || value === 'Live' ? value : 'Stable';

const toSets = (sets: (SetDto | ExerciseSet)[] | undefined): PlannedSet[] =>
  (sets ?? []).map((set, index) => ({
    setNumber: set.setNumber ?? index + 1,
    reps: set.reps,
    weightKg: set.weightKg,
    durationSeconds: set.durationSeconds,
    distanceMeters: set.distanceMeters,
    restSeconds: set.restSeconds,
  }));

function fromExerciseDto(exercise: ExerciseDto): PlannedExercise {
  return {
    id: exercise.exerciseId ?? exercise.exerciseExternalId ?? '',
    externalId: exercise.exerciseExternalId ?? '',
    name: exercise.exerciseName ?? '',
    order: exercise.order ?? 0,
    restSeconds: exercise.restSeconds,
    measure: measureOf(exercise.movementType),
    sets: toSets(exercise.sets),
  };
}

function fromSessionExercise(exercise: SessionExercise): PlannedExercise {
  return {
    id: exercise.exerciseId ?? exercise.exerciseExternalId ?? '',
    externalId: exercise.exerciseExternalId ?? '',
    name: exercise.exerciseName ?? '',
    order: exercise.order ?? 0,
    restSeconds: exercise.restSeconds,
    measure: measureOf(exercise.movementType),
    sets: toSets(exercise.sets),
  };
}

const byOrder = <T extends { order: number }>(items: T[]): T[] => [...items].sort((a, b) => a.order - b.order);

/** A session of the full plan. */
export function fromSessionDto(session: SessionDto): PlannedSession {
  const total = session.totalExerciseCount ?? 0;
  return {
    id: session.sessionId ?? '',
    name: session.name ?? '',
    notes: session.notes,
    order: session.order ?? 0,
    dayOfWeek: session.dayOfWeek,
    // Null while unknown and 0 for an empty session: both hide the duration.
    durationMinutes: session.estimatedDurationMinutes ? session.estimatedDurationMinutes : undefined,
    lock: toLock(session.lockState),
    done: total > 0 && (session.completedExerciseCount ?? 0) >= total,
    workouts: (session.workouts ?? []).map((workout: WorkoutDto) => ({
      id: workout.workoutId ?? '',
      order: workout.order ?? 0,
      name: workout.name ?? '',
      format: parseFormat(workout.format),
      config: workout.formatConfig,
      notes: workout.notes,
      exercises: byOrder((workout.exercises ?? []).map(fromExerciseDto)),
    })),
    standalone: byOrder((session.standaloneExercises ?? []).map(fromExerciseDto)),
  };
}

/** A session of today's call; `lock` and `done` come from the per-session maps of that call. */
export function fromTrainingSession(session: TrainingSession, lock: string | undefined, done: boolean): PlannedSession {
  return {
    id: session.sessionId ?? '',
    name: session.name ?? '',
    notes: session.notes,
    order: session.order ?? 0,
    lock: toLock(lock),
    done,
    workouts: (session.workouts ?? []).map((workout: TrainingWorkout) => ({
      id: workout.workoutId ?? '',
      order: workout.order ?? 0,
      name: workout.name ?? '',
      format: workout.format ?? parseFormat(session.format),
      config: workout.formatConfig ?? session.formatConfig,
      notes: workout.notes,
      exercises: byOrder((workout.exercises ?? []).map(fromSessionExercise)),
    })),
    standalone: byOrder((session.standaloneExercises ?? []).map(fromSessionExercise)),
  };
}

/** Workouts and standalone exercises in their shared order. */
export function blocksOf(session: PlannedSession): Block[] {
  return byOrder<Block>([
    ...session.workouts.map((workout): Block => ({ kind: 'workout', order: workout.order, workout })),
    ...session.standalone.map((exercise): Block => ({ kind: 'exercise', order: exercise.order, exercise })),
  ]);
}

/** Every exercise of the session. */
export const exercisesOf = (session: PlannedSession): PlannedExercise[] => [
  ...session.workouts.flatMap((workout) => workout.exercises),
  ...session.standalone,
];

export const exerciseCount = (session: PlannedSession): number => exercisesOf(session).length;

/** The session, looked up in every week of a plan. */
export function findSession(plan: GetFullTrainingPlanResponse | undefined, sessionId: string): SessionDto | undefined {
  for (const week of plan?.weeks ?? []) {
    const found = (week.sessions ?? []).find((session) => session.sessionId === sessionId);
    if (found) return found;
  }
  return undefined;
}

/** The week a session belongs to. */
export function findWeekOf(plan: GetFullTrainingPlanResponse | undefined, sessionId: string): WeekDto | undefined {
  return (plan?.weeks ?? []).find((week) => (week.sessions ?? []).some((session) => session.sessionId === sessionId));
}

export type SessionKind = 'strength' | 'mixed' | 'forTime' | 'amrap' | 'emom' | 'tabata';

const KIND_OF_FORMAT: Record<WorkoutFormat, SessionKind> = {
  [WorkoutFormat.Standard]: 'strength',
  [WorkoutFormat.ForTime]: 'forTime',
  [WorkoutFormat.AMRAP]: 'amrap',
  [WorkoutFormat.EMOM]: 'emom',
  [WorkoutFormat.Tabata]: 'tabata',
};

/** "Strength" when every block is sets and reps; the format when there is one timed format; otherwise mixed. */
export function sessionKind(session: PlannedSession): SessionKind {
  const timed = new Set(session.workouts.map((workout) => workout.format).filter((f) => f !== WorkoutFormat.Standard));
  if (timed.size === 0) return 'strength';
  const [only] = [...timed];
  const hasStrength =
    session.standalone.length > 0 ||
    session.workouts.some((workout) => workout.format === WorkoutFormat.Standard && workout.exercises.length > 0);
  return timed.size === 1 && !hasStrength && only ? KIND_OF_FORMAT[only] : 'mixed';
}

export const FORMAT_ICONS: Record<WorkoutFormat, SFSymbol> = {
  [WorkoutFormat.Standard]: 'text.alignleft',
  [WorkoutFormat.ForTime]: 'flag',
  [WorkoutFormat.AMRAP]: 'repeat',
  [WorkoutFormat.EMOM]: 'timer',
  [WorkoutFormat.Tabata]: 'chart.bar',
};

export const FORMAT_COLOURS: Record<WorkoutFormat, { ink: keyof Colors; soft: keyof Colors }> = {
  [WorkoutFormat.Standard]: { ink: 'fmtStandard', soft: 'fmtStandardSoft' },
  [WorkoutFormat.ForTime]: { ink: 'fmtForTime', soft: 'fmtForTimeSoft' },
  [WorkoutFormat.AMRAP]: { ink: 'fmtAmrap', soft: 'fmtAmrapSoft' },
  [WorkoutFormat.EMOM]: { ink: 'fmtEmom', soft: 'fmtEmomSoft' },
  [WorkoutFormat.Tabata]: { ink: 'fmtTabata', soft: 'fmtTabataSoft' },
};

/** i18n key suffix of a format's name. */
export const FORMAT_KEYS: Record<WorkoutFormat, string> = {
  [WorkoutFormat.Standard]: 'standard',
  [WorkoutFormat.ForTime]: 'forTime',
  [WorkoutFormat.AMRAP]: 'amrap',
  [WorkoutFormat.EMOM]: 'emom',
  [WorkoutFormat.Tabata]: 'tabata',
};

const roundMinutes = (seconds: number): number => Math.round((seconds / 60) * 10) / 10;

/** The headline minutes of a timed workout (cap or total run time), when its config has the numbers. */
export function formatMinutes(format: WorkoutFormat, config: WodConfig | undefined): number | undefined {
  if (!config) return undefined;
  if ((format === WorkoutFormat.ForTime || format === WorkoutFormat.AMRAP) && config.timeCapSeconds) {
    return roundMinutes(config.timeCapSeconds);
  }
  if (format === WorkoutFormat.EMOM && config.intervalSeconds && config.totalRounds) {
    return roundMinutes(config.intervalSeconds * config.totalRounds);
  }
  if (format === WorkoutFormat.Tabata && config.totalRounds && (config.workSeconds || config.restSeconds)) {
    return roundMinutes(((config.workSeconds ?? 0) + (config.restSeconds ?? 0)) * config.totalRounds);
  }
  return undefined;
}

/** The time cap in minutes, for any format that carries one. */
export const capMinutes = (config: WodConfig | undefined): number | undefined =>
  config?.timeCapSeconds ? roundMinutes(config.timeCapSeconds) : undefined;

/** The first planned amount of an exercise (reps, seconds or metres), or an en dash when the plan has none. */
export function exerciseTarget(exercise: PlannedExercise): string {
  const first = exercise.sets[0];
  const value = exercise.measure === 'seconds' ? first?.durationSeconds : exercise.measure === 'meters' ? first?.distanceMeters : first?.reps;
  return value === undefined ? '–' : String(value);
}

const valueOf = (set: PlannedSet, measure: Measure): number | undefined =>
  measure === 'seconds' ? set.durationSeconds : measure === 'meters' ? set.distanceMeters : set.reps;

const UNIT_SUFFIX: Record<Measure, string> = { reps: '', seconds: ' s', meters: ' m' };

/** "4 × 6", "3 × 8–10", "3 × 45 s"; empty when the exercise has no sets. */
export function prescription(exercise: PlannedExercise): string {
  const count = exercise.sets.length;
  if (count === 0) return '';
  const values = exercise.sets
    .map((set) => valueOf(set, exercise.measure))
    .filter((value): value is number => value !== undefined && value > 0);
  if (values.length === 0) return `${count} ×`;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range = low === high ? `${low}` : `${low}–${high}`;
  return `${count} × ${range}${UNIT_SUFFIX[exercise.measure]}`;
}

/** mm:ss, or h:mm:ss from an hour on. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${String(minutes).padStart(2, '0')}:${rest}`;
}

/** 1 = Monday … 7 = Sunday of a local date. */
export const isoWeekday = (date: Date = new Date()): number => ((date.getDay() + 6) % 7) + 1;

/** The sessions of a week in day order. */
export function weekSessions(week: WeekDto | undefined): SessionDto[] {
  return [...(week?.sessions ?? [])].sort(
    (a, b) => (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0) || (a.order ?? 0) - (b.order ?? 0),
  );
}

export const isSessionDone = (session: SessionDto): boolean =>
  (session.totalExerciseCount ?? 0) > 0 && (session.completedExerciseCount ?? 0) >= (session.totalExerciseCount ?? 0);

/** The week the plan is in now. */
export const currentWeekOf = (plan: GetFullTrainingPlanResponse | undefined): WeekDto | undefined =>
  (plan?.weeks ?? []).find((week) => week.weekNumber === plan?.currentWeek);

export type StripCell = 'done' | 'now' | 'idle';

/** Monday to Sunday: done when the day has sessions and all are done, ringed on today. */
export function weekStrip(week: WeekDto | undefined, today: number): StripCell[] {
  const sessions = weekSessions(week);
  return Array.from({ length: 7 }, (_, index) => {
    const day = index + 1;
    const ofDay = sessions.filter((session) => session.dayOfWeek === day);
    if (ofDay.length > 0 && ofDay.every(isSessionDone)) return 'done';
    return day === today ? 'now' : 'idle';
  });
}

export type PlanRow =
  | { kind: 'past'; from: number; to: number; sessions: number }
  | { kind: 'now'; week: number; done: number; total: number }
  | { kind: 'next'; week: number; sessions: number }
  | { kind: 'preparing'; from: number; to: number };

/** The rows of the full-plan list: finished weeks as one row, this week, published weeks, then the unpublished rest. */
export function planRows(plan: GetFullTrainingPlanResponse): PlanRow[] {
  const weeks = [...(plan.weeks ?? [])].sort((a, b) => (a.weekNumber ?? 0) - (b.weekNumber ?? 0));
  const current = plan.currentWeek;
  const rows: PlanRow[] = [];

  const past = current === undefined ? [] : weeks.filter((week) => (week.weekNumber ?? 0) < current);
  if (past.length > 0) {
    rows.push({
      kind: 'past',
      from: past[0]?.weekNumber ?? 1,
      to: past[past.length - 1]?.weekNumber ?? 1,
      sessions: past.reduce((sum, week) => sum + (week.sessions ?? []).length, 0),
    });
  }
  for (const week of weeks) {
    const number = week.weekNumber ?? 0;
    const sessions = week.sessions ?? [];
    if (number === current) {
      rows.push({ kind: 'now', week: number, done: sessions.filter(isSessionDone).length, total: sessions.length });
    } else if (current === undefined || number > current) {
      rows.push({ kind: 'next', week: number, sessions: sessions.length });
    }
  }
  const lastPublished = weeks.reduce((max, week) => Math.max(max, week.weekNumber ?? 0), 0);
  const total = plan.totalWeeks ?? lastPublished;
  if (total > lastPublished) rows.push({ kind: 'preparing', from: lastPublished + 1, to: total });
  return rows;
}

/** Plan id route params arrive as free text; only a Guid is kept. */
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGuid = (value: string | undefined): value is string => value !== undefined && GUID.test(value);

/** True when a read-only plan has run out (`runsUntil` is in the past). */
export function isPlanReadOnly(runsUntil: string | undefined, now: Date = new Date()): boolean {
  if (!runsUntil) return false;
  const end = new Date(runsUntil);
  end.setHours(23, 59, 59, 999);
  return end.getTime() < now.getTime();
}
