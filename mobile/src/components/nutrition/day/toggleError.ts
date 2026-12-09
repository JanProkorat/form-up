import type { TFunction } from 'i18next';

import { MEAL_LOCKED, PAST_DAY_LOCKED, getTopLevelErrorCode } from '@/api/nutrition';

/** The translated message for a refused tick: a locked meal or day says so, anything else is a plain failure. */
export function toggleErrorText(t: TFunction, error: unknown): string {
  const code = getTopLevelErrorCode(error);
  return code === MEAL_LOCKED || code === PAST_DAY_LOCKED ? t('nutritionDay.errors.locked') : t('nutritionMeal.errors.toggle');
}
