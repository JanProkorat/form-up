import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExerciseEquipment, MuscleGroup, WorkoutFormat, WorkoutOwnerTab } from '@/api/generated';
import { MAX_TAG_FILTER } from '@/hooks/useExerciseListParams';

export const WORKOUTS_PAGE_SIZE = 12;

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The library tab as it reads in the URL; All is the absence of the param. */
const TAB_PARAM: Record<WorkoutOwnerTab, string | null> = {
  [WorkoutOwnerTab.All]: null,
  [WorkoutOwnerTab.Mine]: 'mine',
  [WorkoutOwnerTab.Public]: 'public',
};

export interface WorkoutListFilters {
  search: string;
  owner: WorkoutOwnerTab;
  bodyPart: MuscleGroup | null;
  format: WorkoutFormat | null;
  equipment: ExerciseEquipment | null;
  tags: string[];
  page: number;
  pageSize: number;
}

export interface UseWorkoutListParamsResult {
  filters: WorkoutListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setOwner: (value: WorkoutOwnerTab) => void;
  setBodyPart: (value: MuscleGroup | null) => void;
  setFormat: (value: WorkoutFormat | null) => void;
  setEquipment: (value: ExerciseEquipment | null) => void;
  /** Replaces the selected tag ids, capped at `MAX_TAG_FILTER`. */
  setTags: (tags: string[]) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter; leaves the tab alone. */
  clearFilters: () => void;
}

function parseEnum<T extends string>(value: string | null, allowed: Record<string, T>): T | null {
  const valid: readonly string[] = Object.values(allowed);
  return value && valid.includes(value) ? (value as T) : null;
}

function parseOwner(value: string | null): WorkoutOwnerTab {
  const match = Object.values(WorkoutOwnerTab).find((tab) => TAB_PARAM[tab] === value);
  return match ?? WorkoutOwnerTab.All;
}

function parseTags(value: string | null): string[] {
  if (!value) {
    return [];
  }
  const tags = value
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => GUID_PATTERN.test(tag));
  return Array.from(new Set(tags)).slice(0, MAX_TAG_FILTER);
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

type UrlPatch = Partial<Record<'q' | 'tab' | 'body' | 'format' | 'equipment' | 'tags' | 'page', string | null>>;

/**
 * Owns the workouts page's filter state in the URL: `q`, `tab`, `body`, `format`, `equipment`, `tags`, `page`.
 * Every filter or tab change drops `page`, so the list returns to page 1. Mirrors `useExerciseListParams`.
 */
export function useWorkoutListParams(): UseWorkoutListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<WorkoutListFilters>(
    () => ({
      search: searchParams.get('q') ?? '',
      owner: parseOwner(searchParams.get('tab')),
      bodyPart: parseEnum(searchParams.get('body'), MuscleGroup),
      format: parseEnum(searchParams.get('format'), WorkoutFormat),
      equipment: parseEnum(searchParams.get('equipment'), ExerciseEquipment),
      tags: parseTags(searchParams.get('tags')),
      page: parsePage(searchParams.get('page')),
      pageSize: WORKOUTS_PAGE_SIZE,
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
  const setOwner = useCallback((value: WorkoutOwnerTab) => update({ tab: TAB_PARAM[value], page: null }), [update]);
  const setBodyPart = useCallback((value: MuscleGroup | null) => update({ body: value, page: null }), [update]);
  const setFormat = useCallback((value: WorkoutFormat | null) => update({ format: value, page: null }), [update]);
  const setEquipment = useCallback((value: ExerciseEquipment | null) => update({ equipment: value, page: null }), [update]);

  const setTags = useCallback(
    (tags: string[]) => {
      const capped = Array.from(new Set(tags)).slice(0, MAX_TAG_FILTER);
      update({ tags: capped.length ? capped.join(',') : null, page: null });
    },
    [update],
  );

  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);

  const clearFilters = useCallback(
    () => update({ q: null, body: null, format: null, equipment: null, tags: null, page: null }),
    [update],
  );

  return { filters, setSearch, setOwner, setBodyPart, setFormat, setEquipment, setTags, setPage, clearFilters };
}
