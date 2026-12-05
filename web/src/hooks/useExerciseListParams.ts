import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExerciseCategory, ExerciseEquipment, ExerciseVisibility, MuscleGroup } from '@/api/generated';
import { FoodSortDirection as SortDirection } from '@/api/food-types';

export const EXERCISES_PAGE_SIZE = 20;
/** The backend rejects a search with more tag ids than this. */
export const MAX_TAG_FILTER = 20;

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ExerciseSortField = 'name' | 'equipment' | 'category' | 'library';
const SORT_FIELDS: readonly string[] = ['name', 'equipment', 'category', 'library'];

/** `sortBy: null` is the explicit "keep the server order" state (URL `sort=none`); an absent param is Name ascending. */
export interface ExerciseSortState {
  sortBy: ExerciseSortField | null;
  sortDir: SortDirection;
}

const DEFAULT_SORT: ExerciseSortState = { sortBy: 'name', sortDir: SortDirection.Ascending };
const CLEARED_SORT: ExerciseSortState = { sortBy: null, sortDir: SortDirection.Ascending };

export interface ExerciseListFilters {
  search: string;
  bodyPart: MuscleGroup | null;
  equipment: ExerciseEquipment | null;
  category: ExerciseCategory | null;
  owner: ExerciseVisibility | null;
  tags: string[];
  sortBy: ExerciseSortField | null;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
}

export interface UseExerciseListParamsResult {
  filters: ExerciseListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setBodyPart: (value: MuscleGroup | null) => void;
  setEquipment: (value: ExerciseEquipment | null) => void;
  setCategory: (value: ExerciseCategory | null) => void;
  setOwner: (value: ExerciseVisibility | null) => void;
  /** Replaces the selected tag ids, capped at `MAX_TAG_FILTER`. */
  setTags: (tags: string[]) => void;
  /** Cycles the column: ascending, descending, then the server order. Client-side, current page only. */
  cycleSort: (field: ExerciseSortField) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter; leaves the sort alone. */
  clearFilters: () => void;
}

function parseEnum<T extends string>(value: string | null, allowed: Record<string, T>): T | null {
  const valid: readonly string[] = Object.values(allowed);
  return value && valid.includes(value) ? (value as T) : null;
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

function parseSort(value: string | null): ExerciseSortState {
  if (!value) {
    return DEFAULT_SORT;
  }
  if (value === 'none') {
    return CLEARED_SORT;
  }
  const [field, direction] = value.split('-');
  if (!field || !SORT_FIELDS.includes(field) || (direction !== 'asc' && direction !== 'desc')) {
    return DEFAULT_SORT;
  }
  return {
    sortBy: field as ExerciseSortField,
    sortDir: direction === 'desc' ? SortDirection.Descending : SortDirection.Ascending,
  };
}

function serializeSort(state: ExerciseSortState): string {
  if (state.sortBy === null) {
    return 'none';
  }
  return `${state.sortBy}-${state.sortDir === SortDirection.Descending ? 'desc' : 'asc'}`;
}

function nextSortState(current: ExerciseSortState, field: ExerciseSortField): ExerciseSortState {
  if (current.sortBy !== field) {
    return { sortBy: field, sortDir: SortDirection.Ascending };
  }
  return current.sortDir === SortDirection.Ascending ? { sortBy: field, sortDir: SortDirection.Descending } : CLEARED_SORT;
}

type UrlPatch = Partial<Record<'q' | 'body' | 'equipment' | 'category' | 'owner' | 'tags' | 'sort' | 'page', string | null>>;

/**
 * Owns the exercises page's filter state in the URL: `q`, `body`, `equipment`, `category`, `owner`, `tags`,
 * `sort`, `page`. Every filter change drops `page`, so the list returns to page 1. Mirrors
 * `useIngredientListParams`.
 */
export function useExerciseListParams(): UseExerciseListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<ExerciseListFilters>(() => {
    const sort = parseSort(searchParams.get('sort'));
    return {
      search: searchParams.get('q') ?? '',
      bodyPart: parseEnum(searchParams.get('body'), MuscleGroup),
      equipment: parseEnum(searchParams.get('equipment'), ExerciseEquipment),
      category: parseEnum(searchParams.get('category'), ExerciseCategory),
      owner: parseEnum(searchParams.get('owner'), ExerciseVisibility),
      tags: parseTags(searchParams.get('tags')),
      sortBy: sort.sortBy,
      sortDir: sort.sortDir,
      page: parsePage(searchParams.get('page')),
      pageSize: EXERCISES_PAGE_SIZE,
    };
  }, [searchParams]);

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
  const setBodyPart = useCallback((value: MuscleGroup | null) => update({ body: value, page: null }), [update]);
  const setEquipment = useCallback((value: ExerciseEquipment | null) => update({ equipment: value, page: null }), [update]);
  const setCategory = useCallback((value: ExerciseCategory | null) => update({ category: value, page: null }), [update]);
  const setOwner = useCallback((value: ExerciseVisibility | null) => update({ owner: value, page: null }), [update]);

  const setTags = useCallback(
    (tags: string[]) => {
      const capped = Array.from(new Set(tags)).slice(0, MAX_TAG_FILTER);
      update({ tags: capped.length ? capped.join(',') : null, page: null });
    },
    [update],
  );

  const cycleSort = useCallback(
    (field: ExerciseSortField) => {
      // Derive from the previous params, not the rendered ones: those can lag during rapid clicks.
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set('sort', serializeSort(nextSortState(parseSort(previous.get('sort')), field)));
        return next;
      });
    },
    [setSearchParams],
  );

  const setPage = useCallback((page: number) => update({ page: page > 1 ? String(page) : null }), [update]);

  const clearFilters = useCallback(
    () => update({ q: null, body: null, equipment: null, category: null, owner: null, tags: null, page: null }),
    [update],
  );

  return { filters, setSearch, setBodyPart, setEquipment, setCategory, setOwner, setTags, cycleSort, setPage, clearFilters };
}
