import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExerciseDifficulty, MuscleGroup, SessionDurationRange, SessionOwnerTab, WorkoutFormat } from '@/api/generated';

export const SESSIONS_PAGE_SIZE = 12;

/** The Time filter's buckets. They do not overlap, so a session lands in exactly one. */
export type SessionTimeRange = 'upTo30' | 'from31to45' | 'from46to60' | 'over60';

export const SESSION_TIME_RANGES: readonly SessionTimeRange[] = ['upTo30', 'from31to45', 'from46to60', 'over60'];

/** The duration bucket each Time filter value sends to the list endpoint. */
export const SESSION_TIME_DURATION: Record<SessionTimeRange, SessionDurationRange> = {
  upTo30: SessionDurationRange.UpTo30,
  from31to45: SessionDurationRange.From31To45,
  from46to60: SessionDurationRange.From46To60,
  over60: SessionDurationRange.Over60,
};

/** The library tab as it reads in the URL; All is the absence of the param. */
const TAB_PARAM: Record<SessionOwnerTab, string | null> = {
  [SessionOwnerTab.All]: null,
  [SessionOwnerTab.Mine]: 'mine',
  [SessionOwnerTab.Public]: 'public',
};

export interface SessionListFilters {
  search: string;
  owner: SessionOwnerTab;
  bodyPart: MuscleGroup | null;
  format: WorkoutFormat | null;
  level: ExerciseDifficulty | null;
  time: SessionTimeRange | null;
  page: number;
  pageSize: number;
}

export interface UseSessionListParamsResult {
  filters: SessionListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setOwner: (value: SessionOwnerTab) => void;
  setBodyPart: (value: MuscleGroup | null) => void;
  setFormat: (value: WorkoutFormat | null) => void;
  setLevel: (value: ExerciseDifficulty | null) => void;
  setTime: (value: SessionTimeRange | null) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter; leaves the tab alone. */
  clearFilters: () => void;
}

function parseEnum<T extends string>(value: string | null, allowed: Record<string, T>): T | null {
  const valid: readonly string[] = Object.values(allowed);
  return value && valid.includes(value) ? (value as T) : null;
}

function parseTime(value: string | null): SessionTimeRange | null {
  return SESSION_TIME_RANGES.find((range) => range === value) ?? null;
}

function parseOwner(value: string | null): SessionOwnerTab {
  const match = Object.values(SessionOwnerTab).find((tab) => TAB_PARAM[tab] === value);
  return match ?? SessionOwnerTab.All;
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

type UrlPatch = Partial<Record<'q' | 'tab' | 'body' | 'format' | 'level' | 'time' | 'page', string | null>>;

/**
 * Owns the sessions page's filter state in the URL: `q`, `tab`, `body`, `format`, `level`, `time`, `page`.
 * Every filter or tab change drops `page`, so the list returns to page 1. Mirrors `useWorkoutListParams`.
 */
export function useSessionListParams(): UseSessionListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<SessionListFilters>(
    () => ({
      search: searchParams.get('q') ?? '',
      owner: parseOwner(searchParams.get('tab')),
      bodyPart: parseEnum(searchParams.get('body'), MuscleGroup),
      format: parseEnum(searchParams.get('format'), WorkoutFormat),
      level: parseEnum(searchParams.get('level'), ExerciseDifficulty),
      time: parseTime(searchParams.get('time')),
      page: parsePage(searchParams.get('page')),
      pageSize: SESSIONS_PAGE_SIZE,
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
  const setOwner = useCallback((value: SessionOwnerTab) => update({ tab: TAB_PARAM[value], page: null }), [update]);
  const setBodyPart = useCallback((value: MuscleGroup | null) => update({ body: value, page: null }), [update]);
  const setFormat = useCallback((value: WorkoutFormat | null) => update({ format: value, page: null }), [update]);
  const setLevel = useCallback((value: ExerciseDifficulty | null) => update({ level: value, page: null }), [update]);
  const setTime = useCallback((value: SessionTimeRange | null) => update({ time: value, page: null }), [update]);
  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);
  const clearFilters = useCallback(
    () => update({ q: null, body: null, format: null, level: null, time: null, page: null }),
    [update],
  );

  return { filters, setSearch, setOwner, setBodyPart, setFormat, setLevel, setTime, setPage, clearFilters };
}
