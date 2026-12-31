import type { TFunction } from 'i18next';
import { WorkoutFormat } from '@/api/generated';
import type { DraftExercise } from '@/components/training/workouts/editor/workoutEditorModel';
import { MEASURE_TARGET } from '@/components/training/workouts/workoutFormatModel';
import { decimalText } from '@/lib/figures';

/** "8" or "8–12" from the sets' typed values: one value when all are equal, else the lowest and highest as typed. */
function rangeText(values: readonly string[]): string {
  const typed = values
    .map((text) => text.trim())
    .filter((text) => text !== '')
    .map((text) => ({ text, value: Number(text.replace(',', '.')) }))
    .filter((entry) => Number.isFinite(entry.value) && entry.value > 0);
  if (typed.length === 0) {
    return '';
  }
  const low = typed.reduce((best, entry) => (entry.value < best.value ? entry : best));
  const high = typed.reduce((best, entry) => (entry.value > best.value ? entry : best));
  return low.value === high.value ? decimalText(low.text) : `${decimalText(low.text)}–${decimalText(high.text)}`;
}

/** The target of a row's sets with its unit: "10", "45 s" or "200 m", as a range when the sets (or a rep range) differ. */
function targetText(exercise: DraftExercise): string {
  const target = MEASURE_TARGET[exercise.movementType];
  const values = exercise.sets.flatMap((set) => (target === 'reps' ? [set.reps, set.repsMax] : [set[target]]));
  const range = rangeText(values);
  if (!range) {
    return '';
  }
  return target === 'durationSeconds' ? `${range} s` : target === 'distanceMeters' ? `${range} m` : range;
}

/**
 * A row's figures as the board shows them: the lead ("3 × 10", "2 × 45 s"; "10x" or "45 s" outside sets and reps)
 * and the detail on the right (weight range, and for sets and reps the rest).
 */
export function rowFigures(
  exercise: DraftExercise,
  format: WorkoutFormat,
  t: TFunction,
): { lead: string; detail: string; weight: string; rest: string } {
  const standard = format === WorkoutFormat.Standard;
  const first = exercise.sets[0];
  const target = targetText(exercise);
  const repsOnly = MEASURE_TARGET[exercise.movementType] === 'reps';
  // Standard rows read "sets × target"; other formats have no sets to count.
  const lead = !target
    ? ''
    : standard
      ? t('sessionsPage.editor.blocks.prescription', { sets: exercise.sets.length, target })
      : repsOnly
        ? `${target}x`
        : target;
  const range = rangeText(exercise.sets.map((set) => set.weightKg));
  const weight = range ? `${range} kg` : '';
  const rest = standard && Number(first?.restSeconds) > 0 ? t('sessionsPage.editor.blocks.rest', { seconds: first?.restSeconds }) : '';
  // The Day view shows weight and rest together on the right; the popup puts the weight beside the lead.
  const detail = [weight, rest].filter(Boolean).join(' · ');
  return { lead, detail, weight, rest };
}
