import type { DraftExercise, DraftSet, WorkoutDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import { addSet, patchExercise, patchTarget } from '@/components/training/workouts/editor/workoutEditorModel';

/** The most sets the popup's count field sets; more stays possible in the Day view's set table. */
export const MAX_POPUP_SETS = 20;

/** The set fields the popup edits as one value for the whole exercise. */
export type SharedField = 'reps' | 'durationSeconds' | 'distanceMeters' | 'weightKg';

/** Whether every set of the exercise holds the same value in each of the fields (a rep range counts as different). */
export function setsAgree(exercise: DraftExercise, fields: readonly SharedField[]): boolean {
  const [first, ...rest] = exercise.sets;
  if (!first) {
    return true;
  }
  return first.repsMax.trim() === '' && rest.every((set) => set.repsMax.trim() === '' && fields.every((field) => set[field] === first[field]));
}

/** The exercise with `field` set to `value` on every set (a single target is created when there is none). */
export function setOnAllSets(view: WorkoutDraft, exerciseKey: string, field: SharedField, value: string): WorkoutDraft {
  const exercise = view.exercises.find((candidate) => candidate.key === exerciseKey);
  if (!exercise) {
    return view;
  }
  if (exercise.sets.length === 0) {
    return patchTarget(view, exerciseKey, { [field]: value });
  }
  // A typed target replaces a rep range: the popup shows one number.
  const extra: Partial<DraftSet> = field === 'reps' ? { repsMax: '' } : {};
  return patchExercise(view, exerciseKey, { sets: exercise.sets.map((set) => ({ ...set, [field]: value, ...extra })) });
}

/** The exercise with exactly `count` sets: extra ones copy the last set, surplus ones go from the end. */
export function setSetCount(view: WorkoutDraft, exerciseKey: string, count: number): WorkoutDraft {
  const exercise = view.exercises.find((candidate) => candidate.key === exerciseKey);
  const wanted = Math.min(Math.max(Math.trunc(count), 1), MAX_POPUP_SETS);
  if (!exercise || !Number.isFinite(count) || exercise.sets.length === wanted) {
    return view;
  }
  if (exercise.sets.length > wanted) {
    return patchExercise(view, exerciseKey, { sets: exercise.sets.slice(0, wanted) });
  }
  let next = view;
  for (let index = exercise.sets.length; index < wanted; index += 1) {
    next = addSet(next, exerciseKey);
  }
  return next;
}
