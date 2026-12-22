/** A locked session's plan next to what the client logged, block by block. */
import {
  WorkoutFormat,
  type LoggedSetDto,
  type SessionExecutionDto,
  type SessionExercise,
  type TrainingSession,
  type ExerciseSet,
  type WodConfig,
  type WodResult,
} from '@/api/generated';

export interface LoggedSet {
  set: LoggedSetDto;
  asPlanned: boolean;
}

export interface ExerciseResult {
  key: string;
  name: string;
  externalId: string;
  done: boolean;
  planned: ExerciseSet[];
  logged: LoggedSet[];
}

export interface BlockResult {
  key: string;
  name: string;
  format: WorkoutFormat;
  formatConfig: WodConfig | undefined;
  score: WodResult | undefined;
  exercises: ExerciseResult[];
}

export interface SessionResult {
  blocks: BlockResult[];
  done: number;
  total: number;
}

const same = (planned: number | null | undefined, actual: number | null | undefined) => planned == null || planned === actual;

/** A rep count inside the planned range, and every other planned number met, is as planned. */
function isAsPlanned(planned: ExerciseSet | undefined, actual: LoggedSetDto): boolean {
  if (!planned) {
    return false;
  }
  const reps = actual.actualReps;
  const repsMet = planned.reps == null || (reps != null && reps >= planned.reps && reps <= (planned.repsMax ?? planned.reps));
  return (
    repsMet &&
    same(planned.weightKg, actual.actualWeightKg) &&
    same(planned.durationSeconds, actual.actualDurationSeconds) &&
    same(planned.distanceMeters, actual.actualDistanceMeters)
  );
}

export function sessionResult(session: TrainingSession, execution: SessionExecutionDto | undefined): SessionResult {
  const doneIds = new Set(execution?.doneExerciseInstanceIds ?? []);

  function exerciseResult(exercise: SessionExercise, workoutId: string | undefined): ExerciseResult {
    const externalId = exercise.exerciseExternalId ?? '';
    const planned = [...(exercise.sets ?? [])].sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0));
    const sets =
      (workoutId ? execution?.loggedSetsByWorkoutAndExercise?.[`${workoutId}:${externalId}`] : execution?.loggedSetsByExercise?.[externalId]) ?? [];
    return {
      key: exercise.exerciseId ?? externalId,
      name: exercise.exerciseName ?? '',
      externalId,
      done: doneIds.has(exercise.exerciseId ?? ''),
      planned,
      logged: [...sets]
        .sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0))
        .map((set) => ({ set, asPlanned: isAsPlanned(planned.find((candidate) => candidate.setNumber === set.setNumber), set) })),
    };
  }

  const blocks = [
    ...(session.workouts ?? []).map((workout) => ({
      order: workout.order ?? 0,
      key: workout.workoutId ?? '',
      name: workout.name ?? '',
      format: workout.format ?? WorkoutFormat.Standard,
      formatConfig: workout.formatConfig ?? undefined,
      score: execution?.workoutResults?.find((result) => result.workoutId === workout.workoutId)?.wodResult ?? undefined,
      exercises: [...(workout.exercises ?? [])]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((exercise) => exerciseResult(exercise, workout.workoutId)),
    })),
    ...(session.standaloneExercises ?? []).map((exercise) => ({
      order: exercise.order ?? 0,
      key: exercise.exerciseId ?? '',
      name: exercise.exerciseName ?? '',
      format: exercise.format ?? WorkoutFormat.Standard,
      formatConfig: (exercise.formatConfig as WodConfig | null | undefined) ?? undefined,
      score: undefined,
      exercises: [exerciseResult(exercise, undefined)],
    })),
  ].sort((a, b) => a.order - b.order);
  const exercises = blocks.flatMap((block) => block.exercises);

  return {
    blocks,
    done: execution?.doneExerciseCount ?? exercises.filter((exercise) => exercise.done).length,
    total: execution?.totalExerciseCount ?? exercises.length,
  };
}

export interface SetNumbers {
  reps?: number | null;
  repsMax?: number | null;
  durationSeconds?: number | null;
  distanceMeters?: number | null;
}

/** The unit a row of sets is counted in. */
export type SetMeasure = 'reps' | 'durationSeconds' | 'distanceMeters';

export function setMeasure(sets: readonly SetNumbers[]): SetMeasure {
  if (sets.some((set) => set.reps != null)) return 'reps';
  if (sets.some((set) => set.durationSeconds != null)) return 'durationSeconds';
  if (sets.some((set) => set.distanceMeters != null)) return 'distanceMeters';
  return 'reps';
}

/** A set's figure: "8", "6–8" or a dash when nothing is planned. */
export function setFigure(set: SetNumbers, measure: SetMeasure): string {
  const value = set[measure];
  if (value == null) return '–';
  return measure === 'reps' && set.repsMax != null && set.repsMax !== value ? `${value}–${set.repsMax}` : String(value);
}

/** The distinct weights in order, "40 · 45", or undefined without any. */
export function weightFigure(weights: readonly (number | null | undefined)[]): string | undefined {
  const distinct = [...new Set(weights.filter((weight): weight is number => weight != null))];
  return distinct.length > 0 ? distinct.join(' · ') : undefined;
}
