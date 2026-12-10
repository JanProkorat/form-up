import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TrainingTemplateGoal, TrainingTemplateLengthRange } from '@/api/generated';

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
  goal: TrainingTemplateGoal | null;
  length: TrainingTemplateLength | null;
  /** Training days per week, 1-7. */
  daysPerWeek: number | null;
  inUse: boolean | null;
  page: number;
  pageSize: number;
}

export interface UseTrainingTemplateListParamsResult {
  filters: TrainingTemplateListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setGoal: (value: TrainingTemplateGoal | null) => void;
  setLength: (value: TrainingTemplateLength | null) => void;
  setDaysPerWeek: (value: number | null) => void;
  setInUse: (value: boolean | null) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter. */
  clearFilters: () => void;
}

function parseGoal(value: string | null): TrainingTemplateGoal | null {
  const valid: readonly string[] = Object.values(TrainingTemplateGoal);
  return value !== null && valid.includes(value) ? (value as TrainingTemplateGoal) : null;
}

function parseLength(value: string | null): TrainingTemplateLength | null {
  return TRAINING_TEMPLATE_LENGTHS.find((length) => length === value) ?? null;
}

function parseDays(value: string | null): number | null {
  const parsed = Number(value);
  return value !== null && Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_DAYS_PER_WEEK ? parsed : null;
}

function parseInUse(value: string | null): boolean | null {
  if (value === 'yes') {
    return true;
  }
  return value === 'no' ? false : null;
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
      goal: parseGoal(searchParams.get('goal')),
      length: parseLength(searchParams.get('length')),
      daysPerWeek: parseDays(searchParams.get('days')),
      inUse: parseInUse(searchParams.get('inUse')),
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
  const setGoal = useCallback((value: TrainingTemplateGoal | null) => update({ goal: value, page: null }), [update]);
  const setLength = useCallback((value: TrainingTemplateLength | null) => update({ length: value, page: null }), [update]);
  const setDaysPerWeek = useCallback(
    (value: number | null) => update({ days: value === null ? null : String(value), page: null }),
    [update],
  );
  const setInUse = useCallback(
    (value: boolean | null) => update({ inUse: value === null ? null : value ? 'yes' : 'no', page: null }),
    [update],
  );
  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);
  const clearFilters = useCallback(
    () => update({ q: null, goal: null, length: null, days: null, inUse: null, page: null }),
    [update],
  );

  return { filters, setSearch, setGoal, setLength, setDaysPerWeek, setInUse, setPage, clearFilters };
}
