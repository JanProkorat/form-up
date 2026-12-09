import type { TFunction } from 'i18next';

import type { PlanMeal } from '@/api/generated';

/** A meal's name: the coach's custom name when it has one, otherwise its kind ("Lunch"). */
export const mealTitle = (t: TFunction, meal: Pick<PlanMeal, 'kind' | 'name'>): string =>
  meal.name?.trim() || (meal.kind ? t(`nutritionMeal.kind.${meal.kind}`) : t('nutritionMeal.title'));
