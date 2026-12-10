import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { fetchFood, foodQueryKey, foodSummaryName } from '@/api/foods';

const FOOD_NAME_STALE_MS = 10 * 60 * 1000;

/**
 * Resolves logged foods to the same localized name the food search shows.
 * A log entry stores one name snapshot; the localized names live on the food itself.
 * Returns a lookup that falls back to the stored name until (or unless) the food loads.
 */
export function useLocalizedFoodNames(foodIds: readonly (string | undefined)[]) {
  const { i18n } = useTranslation();
  const ids = Array.from(new Set(foodIds.filter((id): id is string => Boolean(id))));
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: foodQueryKey(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchFood(id, signal),
      retry: false,
      staleTime: FOOD_NAME_STALE_MS,
    })),
  });

  return (foodId: string | undefined, fallback: string): string => {
    const index = foodId ? ids.indexOf(foodId) : -1;
    const food = index >= 0 ? results[index]?.data : undefined;
    return (food ? foodSummaryName(food, i18n.language) : '') || fallback;
  };
}
