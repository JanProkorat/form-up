import { WorkoutFormat, WorkoutScoring } from '@/api/generated';
import type {
  UpdateWorkoutExerciseRequest,
  UpdateWorkoutRequest,
  WodResult,
  WorkoutExercise,
  WorkoutLogDetail,
} from '@/api/generated';

import { blocksOf } from './model';
import type { Measure, PlannedExercise, PlannedSession, PlannedSet, PlannedWorkout } from './model';

/** One screen of the live workout: an exercise done set by set, or a timed workout done against a clock. */
export type LiveStep =
  | { kind: 'strength'; key: string; workoutId?: string; exercise: PlannedExercise }
  | { kind: 'timed'; key: string; workout: PlannedWorkout }
  | { kind: 'rounds'; key: string; workout: PlannedWorkout; scoring: WorkoutScoring };

/** Rounds a workout runs; 1 when the plan sets none. */
export const roundsOf = (workout: PlannedWorkout): number => Math.max(1, workout.config?.totalRounds ?? 1);

/** A circuit: Standard or ForTime with 2+ rounds, done in the rounds view. EMOM and Tabata count their own rounds. */
export const isCircuit = (workout: PlannedWorkout): boolean =>
  (workout.format === WorkoutFormat.Standard || workout.format === WorkoutFormat.ForTime) && roundsOf(workout) >= 2;

/** What a circuit records; a null scoring is the format's old default. Sets needs exercises to log sets on. */
export function circuitScoring(workout: PlannedWorkout): WorkoutScoring {
  const scoring = workout.config?.scoring ?? (workout.format === WorkoutFormat.ForTime ? WorkoutScoring.Time : WorkoutScoring.Sets);
  return scoring === WorkoutScoring.Sets && workout.exercises.length === 0 ? WorkoutScoring.None : scoring;
}

/**
 * True when reaching the time cap opens the score board (rounds + extra reps): rounds-and-reps scoring, or a
 * For time workout scored by time (a null scoring is the old default, Time). Sets and None ignore the cap.
 */
export function scoresAtCap(workout: PlannedWorkout, scoring: WorkoutScoring | undefined): boolean {
  if (scoring === WorkoutScoring.RoundsAndReps) return true;
  return workout.format === WorkoutFormat.ForTime && (scoring ?? WorkoutScoring.Time) === WorkoutScoring.Time;
}

/** True when a For time workout scored by rounds + reps asks for the score on Finish, not a bare time. */
export const scoresOnFinish = (workout: PlannedWorkout): boolean =>
  workout.format === WorkoutFormat.ForTime && workout.config?.scoring === WorkoutScoring.RoundsAndReps;

type RoundsStep = Extract<LiveStep, { kind: 'rounds' }>;

const isSetsCircuit = (step: RoundsStep): boolean => step.scoring === WorkoutScoring.Sets;

/** The steps of a session in order. Sets-and-reps workouts and standalone exercises give one step per exercise. */
export function buildSteps(session: PlannedSession): LiveStep[] {
  const steps: LiveStep[] = [];
  for (const block of blocksOf(session)) {
    if (block.kind === 'exercise') {
      steps.push({ kind: 'strength', key: block.exercise.id, exercise: block.exercise });
    } else if (isCircuit(block.workout)) {
      steps.push({ kind: 'rounds', key: block.workout.id, workout: block.workout, scoring: circuitScoring(block.workout) });
    } else if (
      block.workout.format === WorkoutFormat.Standard &&
      block.workout.config?.scoring !== WorkoutScoring.Time &&
      block.workout.config?.scoring !== WorkoutScoring.None
    ) {
      for (const exercise of block.workout.exercises) {
        steps.push({ kind: 'strength', key: exercise.id, workoutId: block.workout.id, exercise });
      }
    } else {
      steps.push({ kind: 'timed', key: block.workout.id, workout: block.workout });
    }
  }
  return steps;
}

export type LoggedSet = {
  /** Kilograms; 0 for bodyweight. */
  weightKg: number;
  /** Reps, seconds or metres, by the exercise's measure. */
  amount: number;
  completedAt: string;
};

export type LiveLog = {
  sets: Record<string, LoggedSet[]>;
  wod: Record<string, WodResult>;
};

export const EMPTY_LOG: LiveLog = { sets: {}, wod: {} };

/** True when at least one set or timed result was logged. */
export const hasLogged = (log: LiveLog): boolean =>
  Object.values(log.sets).some((sets) => sets.length > 0) || Object.keys(log.wod).length > 0;

export const loggedSetCount = (log: LiveLog): number =>
  Object.values(log.sets).reduce((sum, sets) => sum + sets.length, 0);

/** Rounds of a Sets circuit already stored: the fewest sets any of its exercises has. */
export const circuitRoundsLogged = (step: RoundsStep, log: LiveLog): number =>
  Math.min(...step.workout.exercises.map((exercise) => log.sets[exercise.id]?.length ?? 0));

/** The planned set a new set starts from: the same number in the plan, else the last planned one. */
export function plannedSetAt(exercise: PlannedExercise, index: number): PlannedSet | undefined {
  return exercise.sets[index] ?? exercise.sets[exercise.sets.length - 1];
}

/** How many sets an exercise runs; at least one, also when the plan lists none. */
export const setCountOf = (exercise: PlannedExercise): number => Math.max(1, exercise.sets.length);

/** What the steppers start at for the next set: the plan, else what was just logged. */
export function startingValues(
  exercise: PlannedExercise,
  index: number,
  previous: LoggedSet | undefined,
): { weightKg: number; amount: number } {
  const planned = plannedSetAt(exercise, index);
  const plannedAmount =
    exercise.measure === 'seconds' ? planned?.durationSeconds : exercise.measure === 'meters' ? planned?.distanceMeters : planned?.reps;
  return {
    weightKg: planned?.weightKg ?? previous?.weightKg ?? 0,
    amount: plannedAmount ?? previous?.amount ?? 0,
  };
}

export const STEP_SIZE: Record<Measure | 'weight', number> = { weight: 2.5, reps: 1, seconds: 5, meters: 10 };

const logged = (sets: LoggedSet[], exercise: PlannedExercise) =>
  sets.map((set, index) => {
    const planned = plannedSetAt(exercise, index);
    return {
      setNumber: index + 1,
      reps: exercise.measure === 'reps' ? set.amount : undefined,
      durationSeconds: exercise.measure === 'seconds' ? set.amount : undefined,
      distanceMeters: exercise.measure === 'meters' ? set.amount : undefined,
      weightKg: set.weightKg > 0 ? set.weightKg : undefined,
      completedAt: set.completedAt,
      plannedReps: planned?.reps,
      plannedWeightKg: planned?.weightKg,
      plannedDurationSeconds: planned?.durationSeconds,
      plannedDistanceMeters: planned?.distanceMeters,
    };
  });

/**
 * The full list the log must hold. The server replaces everything on each save, so this is rebuilt from the whole
 * log every time. A timed result rides on the first exercise of its workout, or on the session when it has none.
 * Workout ids are sent only when every exercise has one, because the server otherwise files them all in one workout.
 */
export function buildRequest(steps: LiveStep[], log: LiveLog, notes?: string): UpdateWorkoutRequest {
  const exercises: UpdateWorkoutExerciseRequest[] = [];
  let sessionResult: WodResult | undefined;

  for (const step of steps) {
    if (step.kind === 'strength') {
      const sets = log.sets[step.key] ?? [];
      if (sets.length === 0) continue;
      exercises.push({
        workoutId: step.workoutId,
        exerciseExternalId: step.exercise.externalId,
        exerciseName: step.exercise.name,
        sets: logged(sets, step.exercise),
      });
      continue;
    }
    if (step.kind === 'rounds' && isSetsCircuit(step)) {
      for (const exercise of step.workout.exercises) {
        const sets = log.sets[exercise.id] ?? [];
        if (sets.length === 0) continue;
        exercises.push({
          workoutId: step.workout.id,
          exerciseExternalId: exercise.externalId,
          exerciseName: exercise.name,
          sets: logged(sets, exercise),
        });
      }
      continue;
    }
    const result = log.wod[step.key];
    if (!result) continue;
    const [first] = step.workout.exercises;
    if (first) {
      exercises.push({
        workoutId: step.workout.id,
        exerciseExternalId: first.externalId,
        exerciseName: first.name,
        wodResult: result,
        sets: [],
      });
    } else {
      sessionResult = result;
    }
  }

  const everyHasWorkout = exercises.every((exercise) => exercise.workoutId !== undefined);
  return {
    notes: notes?.trim() ? notes.trim() : undefined,
    wodResult: sessionResult,
    exercises: everyHasWorkout ? exercises : exercises.map((exercise) => ({ ...exercise, workoutId: undefined })),
  };
}

/** A draft log read back into live state. */
export type RestoredLog = { log: LiveLog; stepIndex: number; allLogged: boolean };

/** True when the step has everything it needs logged: all planned sets, or a timed result. */
function stepComplete(step: LiveStep, log: LiveLog): boolean {
  if (step.kind === 'strength') return (log.sets[step.key]?.length ?? 0) >= setCountOf(step.exercise);
  if (step.kind === 'rounds' && isSetsCircuit(step)) return circuitRoundsLogged(step, log) >= roundsOf(step.workout);
  return step.key in log.wod;
}

const toLoggedSets = (found: WorkoutExercise | undefined, exercise: PlannedExercise): LoggedSet[] =>
  (found?.sets ?? []).map((set): LoggedSet => ({
    weightKg: set.weightKg ?? 0,
    amount: (exercise.measure === 'seconds' ? set.durationSeconds : exercise.measure === 'meters' ? set.distanceMeters : set.reps) ?? 0,
    completedAt: set.completedAt ?? new Date().toISOString(),
  }));

/**
 * The inverse of `buildRequest`: maps the exercises of a stored draft back onto the steps by exercise id, in order,
 * so two steps with the same exercise each take one stored entry. The stored sets carry no step key, only the
 * exercise id; stored entries that match no step are dropped. A timed result is restored from the first exercise of
 * its workout, or from the session for a workout without exercises. The session holds one result only, so with two
 * such workouts the first takes it and the second starts fresh. `stepIndex` is the first step not yet complete (the last one when all are, then `allLogged` is true).
 */
export function restoreLog(steps: LiveStep[], stored: WorkoutLogDetail | undefined): RestoredLog {
  const log: LiveLog = { sets: {}, wod: {} };
  const pending = [...(stored?.exercises ?? [])];
  let sessionResult = stored?.wodResult;
  const take = (matches: (exercise: WorkoutExercise) => boolean): WorkoutExercise | undefined => {
    const at = pending.findIndex(matches);
    return at < 0 ? undefined : pending.splice(at, 1)[0];
  };

  for (const step of steps) {
    if (step.kind === 'strength') {
      const found = take((e) => e.exerciseExternalId === step.exercise.externalId && (e.sets?.length ?? 0) > 0);
      const sets = toLoggedSets(found, step.exercise);
      if (sets.length > 0) log.sets[step.key] = sets;
    } else if (step.kind === 'rounds' && isSetsCircuit(step)) {
      for (const exercise of step.workout.exercises) {
        const found = take((e) => e.exerciseExternalId === exercise.externalId && (e.sets?.length ?? 0) > 0);
        const sets = toLoggedSets(found, exercise);
        if (sets.length > 0) log.sets[exercise.id] = sets;
      }
    } else {
      const first = step.workout.exercises[0];
      if (first) {
        const found = take((e) => e.exerciseExternalId === first.externalId && e.wodResult !== undefined);
        if (found?.wodResult) log.wod[step.key] = found.wodResult;
      } else if (sessionResult) {
        log.wod[step.key] = sessionResult;
        sessionResult = undefined;
      }
    }
  }

  const firstOpen = steps.findIndex((step) => !stepComplete(step, log));
  const allLogged = steps.length > 0 && firstOpen < 0;
  return { log, stepIndex: allLogged ? steps.length - 1 : Math.max(0, firstOpen), allLogged };
}

/** Whole seconds since the draft started; 0 when the start is missing or unreadable. Pauses are not accounted for. */
export function elapsedSince(startedAt: string | undefined, now: number = Date.now()): number {
  const started = startedAt ? Date.parse(startedAt) : Number.NaN;
  return Number.isNaN(started) ? 0 : Math.max(0, Math.floor((now - started) / 1000));
}

/**
 * The last list saved for a log, kept in memory until the summary is closed. The summary adds the coach note to it:
 * the server accepts a save only while the log is still a draft, and a save replaces every exercise.
 */
const drafts = new Map<string, UpdateWorkoutRequest>();

export const rememberDraft = (logId: string, request: UpdateWorkoutRequest): void => {
  drafts.set(logId, request);
};
export const draftOf = (logId: string): UpdateWorkoutRequest | undefined => drafts.get(logId);
export const forgetDraft = (logId: string): void => {
  drafts.delete(logId);
};
