import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TrainingTemplateGoal, TrainingTemplateLengthRange } from '@/api/generated';
import { IN_USE_VALUES, parseEnumList, parseIntList, serializeList, type InUseValue } from '@/lib/list-param-values';

export const TRAINING_TEMPLATES_PAGE_SIZE = 25;

/** The Length filter's buckets. They do not overlap, so a template lands in exactly one. */
export type TrainingTemplateLength = 'upTo4' | 'from5to8' | 'from9to12' | 'over12';

export const TRAINING_TEMPLATE_LENGTHS: readonly TrainingTemplateLength[] = ['upTo4', 'from5to8', 'from9to12', 'over12'];

/** The length bucket each Length filter value sends to the list endpoint. */
export const TRAINING_TEMPLATE_LENGTH_RANGE: Record<TrainingTemplateLength, TrainingTemplateLengthRange> = {
  upTo4: TrainingTemplateLengthRange.UpTo4,
  from5to8: TrainingTemplateLengthRange.From5To8,
  from9to12: TrainingTemplateLengthRange.From9To12,
  over12: TrainingTemplateLengthRange.Over12,
};

export const MAX_DAYS_PER_WEEK = 7;

export interface TrainingTemplateListFilters {
  search: string;
  goal: TrainingTemplateGoal[];
  length: TrainingTemplateLength[];
  /** Training days per week, each 1-7. */
  daysPerWeek: number[];
  inUse: InUseValue[];
  page: number;
  pageSize: number;
}

export interface UseTrainingTemplateListParamsResult {
  filters: TrainingTemplateListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setGoal: (value: TrainingTemplateGoal[]) => void;
  setLength: (value: TrainingTemplateLength[]) => void;
  setDaysPerWeek: (value: number[]) => void;
  setInUse: (value: InUseValue[]) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter. */
  clearFilters: () => void;
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

type UrlPatch = Partial<Record<'q' | 'goal' | 'length' | 'days' | 'inUse' | 'page', string | null>>;

/**
 * Owns the training templates list's filter state in the URL: `q`, `goal`, `length`, `days`, `inUse`, `page`.
 * Every filter change drops `page`, so the list returns to page 1.
 */
export function useTrainingTemplateListParams(): UseTrainingTemplateListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<TrainingTemplateListFilters>(
    () => ({
      search: searchParams.get('q') ?? '',
      goal: parseEnumList<TrainingTemplateGoal>(searchParams.get('goal'), Object.values(TrainingTemplateGoal)),
      length: parseEnumList<TrainingTemplateLength>(searchParams.get('length'), TRAINING_TEMPLATE_LENGTHS),
      daysPerWeek: parseIntList(searchParams.get('days'), 1, MAX_DAYS_PER_WEEK),
      inUse: parseEnumList<InUseValue>(searchParams.get('inUse'), IN_USE_VALUES),
      page: parsePage(searchParams.get('page')),
      pageSize: TRAINING_TEMPLATES_PAGE_SIZE,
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
  const setGoal = useCallback(
    (value: TrainingTemplateGoal[]) => update({ goal: serializeList(value), page: null }),
    [update],
  );
  const setLength = useCallback(
    (value: TrainingTemplateLength[]) => update({ length: serializeList(value), page: null }),
    [update],
  );
  const setDaysPerWeek = useCallback(
    (value: number[]) => update({ days: serializeList(value), page: null }),
    [update],
  );
  const setInUse = useCallback((value: InUseValue[]) => update({ inUse: serializeList(value), page: null }), [update]);
  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);
  const clearFilters = useCallback(
    () => update({ q: null, goal: null, length: null, days: null, inUse: null, page: null }),
    [update],
  );

  return { filters, setSearch, setGoal, setLength, setDaysPerWeek, setInUse, setPage, clearFilters };
}
