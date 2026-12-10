import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PrimaryGoal } from '@/api/nutrition-plan-templates';
import { IN_USE_VALUES, parseEnumList, parseIntList, serializeList, type InUseValue } from '@/lib/list-param-values';

export const PLAN_TEMPLATES_PAGE_SIZE = 25;

/** The backend rejects a week or meals value of 0 or less; anything above this is not offered by the filters. */
const MAX_FILTER_NUMBER = 99;

export interface PlanTemplateListFilters {
  search: string;
  goal: PrimaryGoal[];
  weekCount: number[];
  mealsPerDay: number[];
  inUse: InUseValue[];
  page: number;
  pageSize: number;
}

export interface UsePlanTemplateListParamsResult {
  filters: PlanTemplateListFilters;
  /** Uses `replace` so Back doesn't walk one step per keystroke; resets page to 1. */
  setSearch: (value: string) => void;
  setGoal: (goal: PrimaryGoal[]) => void;
  setWeekCount: (weeks: number[]) => void;
  setMealsPerDay: (meals: number[]) => void;
  setInUse: (inUse: InUseValue[]) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter. */
  clearFilters: () => void;
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

type UrlPatch = Partial<Record<'q' | 'goal' | 'weeks' | 'meals' | 'inUse' | 'page', string | null>>;

/**
 * Owns the plan-templates list's filter state in the URL: `q`, `goal`, `weeks`, `meals`, `inUse`, `page`. The filters
 * are comma-joined lists (`?goal=LoseFat,Health&weeks=4,8`); a legacy single value (`?weeks=4`, `?inUse=yes`) is a
 * list of one, and an unknown item is dropped on its own.
 */
export function usePlanTemplateListParams(): UsePlanTemplateListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<PlanTemplateListFilters>(
    () => ({
      search: searchParams.get('q') ?? '',
      goal: parseEnumList<PrimaryGoal>(searchParams.get('goal'), Object.values(PrimaryGoal)),
      weekCount: parseIntList(searchParams.get('weeks'), 1, MAX_FILTER_NUMBER),
      mealsPerDay: parseIntList(searchParams.get('meals'), 1, MAX_FILTER_NUMBER),
      inUse: parseEnumList<InUseValue>(searchParams.get('inUse'), IN_USE_VALUES),
      page: parsePage(searchParams.get('page')),
      pageSize: PLAN_TEMPLATES_PAGE_SIZE,
    }),
    [searchParams],
  );

  const update = useCallback(
    (patch: UrlPatch, options: { replace?: boolean } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') {
              next.delete(key);
            } else {
              next.set(key, value);
            }
          }
          return next;
        },
        { replace: options.replace ?? false },
      );
    },
    [setSearchParams],
  );

  const setSearch = useCallback((value: string) => update({ q: value || null, page: null }, { replace: true }), [update]);
  const setGoal = useCallback((goal: PrimaryGoal[]) => update({ goal: serializeList(goal), page: null }), [update]);
  const setWeekCount = useCallback((weeks: number[]) => update({ weeks: serializeList(weeks), page: null }), [update]);
  const setMealsPerDay = useCallback((meals: number[]) => update({ meals: serializeList(meals), page: null }), [update]);
  const setInUse = useCallback((inUse: InUseValue[]) => update({ inUse: serializeList(inUse), page: null }), [update]);
  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);
  const clearFilters = useCallback(
    () => update({ q: null, goal: null, weeks: null, meals: null, inUse: null, page: null }),
    [update],
  );

  return { filters, setSearch, setGoal, setWeekCount, setMealsPerDay, setInUse, setPage, clearFilters };
}
