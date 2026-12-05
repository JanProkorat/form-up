import type { TFunction } from 'i18next';
import { ExerciseVisibility, type ExerciseSummary } from '@/api/generated';
import { FoodSortDirection } from '@/api/food-types';
import type { ExerciseSortField } from '@/hooks/useExerciseListParams';

const VISIBILITY_ORDER: Record<ExerciseVisibility, number> = {
  [ExerciseVisibility.System]: 0,
  [ExerciseVisibility.Mine]: 1,
  [ExerciseVisibility.Shared]: 2,
};

/** The Equipment column text: every equipment label, comma separated. */
export function equipmentText(exercise: ExerciseSummary, t: TFunction): string {
  return (exercise.equipment ?? []).map((item) => t(`enums.equipment.${item}`)).join(', ');
}

function sortKey(exercise: ExerciseSummary, field: ExerciseSortField, t: TFunction): string | number {
  switch (field) {
    case 'name':
      return exercise.name ?? '';
    case 'equipment':
      return equipmentText(exercise, t);
    case 'category':
      return exercise.category ? t(`enums.category.${exercise.category}`) : '';
    case 'library':
      return VISIBILITY_ORDER[exercise.visibility ?? ExerciseVisibility.System];
  }
}

/**
 * Sorts one page of exercises in the browser. The search endpoint has no sort parameter, so this only orders the
 * rows already loaded. `sortBy: null` keeps the server order.
 */
export function sortExercises(
  exercises: ExerciseSummary[],
  sortBy: ExerciseSortField | null,
  sortDir: FoodSortDirection,
  t: TFunction,
  locale: string,
): ExerciseSummary[] {
  if (sortBy === null) {
    return exercises;
  }
  const factor = sortDir === FoodSortDirection.Descending ? -1 : 1;
  return [...exercises].sort((a, b) => {
    const left = sortKey(a, sortBy, t);
    const right = sortKey(b, sortBy, t);
    const result =
      typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), locale);
    return factor * (result || (a.name ?? '').localeCompare(b.name ?? '', locale));
  });
}
