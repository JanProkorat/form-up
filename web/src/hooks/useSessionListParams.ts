import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExerciseDifficulty, MuscleGroup, SessionDurationRange, SessionOwnerTab, WorkoutFormat } from '@/api/generated';
import { parseEnumList, serializeList } from '@/lib/list-param-values';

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
  bodyPart: MuscleGroup[];
  format: WorkoutFormat[];
  level: ExerciseDifficulty[];
  time: SessionTimeRange[];
  page: number;
  pageSize: number;
}

export interface UseSessionListParamsResult {
  filters: SessionListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setOwner: (value: SessionOwnerTab) => void;
  setBodyPart: (value: MuscleGroup[]) => void;
  setFormat: (value: WorkoutFormat[]) => void;
  setLevel: (value: ExerciseDifficulty[]) => void;
  setTime: (value: SessionTimeRange[]) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter; leaves the tab alone. */
  clearFilters: () => void;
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
      bodyPart: parseEnumList<MuscleGroup>(searchParams.get('body'), Object.values(MuscleGroup)),
      format: parseEnumList<WorkoutFormat>(searchParams.get('format'), Object.values(WorkoutFormat)),
      level: parseEnumList<ExerciseDifficulty>(searchParams.get('level'), Object.values(ExerciseDifficulty)),
      time: parseEnumList<SessionTimeRange>(searchParams.get('time'), SESSION_TIME_RANGES),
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
  const setBodyPart = useCallback((value: MuscleGroup[]) => update({ body: serializeList(value), page: null }), [update]);
  const setFormat = useCallback((value: WorkoutFormat[]) => update({ format: serializeList(value), page: null }), [update]);
  const setLevel = useCallback(
    (value: ExerciseDifficulty[]) => update({ level: serializeList(value), page: null }),
    [update],
  );
  const setTime = useCallback((value: SessionTimeRange[]) => update({ time: serializeList(value), page: null }), [update]);
  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);
  const clearFilters = useCallback(
    () => update({ q: null, body: null, format: null, level: null, time: null, page: null }),
    [update],
  );

  return { filters, setSearch, setOwner, setBodyPart, setFormat, setLevel, setTime, setPage, clearFilters };
}
