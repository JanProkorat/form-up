import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExerciseCategory, ExerciseEquipment, ExerciseVisibility, MuscleGroup } from '@/api/generated';
import { FoodSortDirection as SortDirection } from '@/api/food-types';
import { parseEnumList, serializeList } from '@/lib/list-param-values';

export const EXERCISES_PAGE_SIZE = 20;
/** The backend rejects a search with more tag ids than this. */
export const MAX_TAG_FILTER = 20;

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ExerciseSortField = 'name' | 'equipment' | 'category' | 'library';
const SORT_FIELDS: readonly string[] = ['name', 'equipment', 'category', 'library'];

/** The server always sorts; an absent or unreadable `sort` param is Name ascending. */
export interface ExerciseSortState {
  sortBy: ExerciseSortField;
  sortDir: SortDirection;
}

const DEFAULT_SORT: ExerciseSortState = { sortBy: 'name', sortDir: SortDirection.Ascending };

export interface ExerciseListFilters {
  search: string;
  bodyPart: MuscleGroup[];
  equipment: ExerciseEquipment[];
  category: ExerciseCategory[];
  owner: ExerciseVisibility[];
  tags: string[];
  sortBy: ExerciseSortField;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
}

export interface UseExerciseListParamsResult {
  filters: ExerciseListFilters;
  /** Sets the search text (replaces the history entry); resets the page to 1. */
  setSearch: (value: string) => void;
  setBodyPart: (value: MuscleGroup[]) => void;
  setEquipment: (value: ExerciseEquipment[]) => void;
  setCategory: (value: ExerciseCategory[]) => void;
  setOwner: (value: ExerciseVisibility[]) => void;
  /** Replaces the selected tag ids, capped at `MAX_TAG_FILTER`. */
  setTags: (tags: string[]) => void;
  /** Sorts by the column (ascending first, direction toggles on repeat clicks); resets the page to 1. */
  cycleSort: (field: ExerciseSortField) => void;
  setPage: (page: number) => void;
  /** Clears search and every filter; leaves the sort alone. */
  clearFilters: () => void;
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
  return `${state.sortBy}-${state.sortDir === SortDirection.Descending ? 'desc' : 'asc'}`;
}

function nextSortState(current: ExerciseSortState, field: ExerciseSortField): ExerciseSortState {
  if (current.sortBy !== field) {
    return { sortBy: field, sortDir: SortDirection.Ascending };
  }
  return {
    sortBy: field,
    sortDir: current.sortDir === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending,
  };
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
      bodyPart: parseEnumList<MuscleGroup>(searchParams.get('body'), Object.values(MuscleGroup)),
      equipment: parseEnumList<ExerciseEquipment>(searchParams.get('equipment'), Object.values(ExerciseEquipment)),
      category: parseEnumList<ExerciseCategory>(searchParams.get('category'), Object.values(ExerciseCategory)),
      owner: parseEnumList<ExerciseVisibility>(searchParams.get('owner'), Object.values(ExerciseVisibility)),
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
  const setBodyPart = useCallback((value: MuscleGroup[]) => update({ body: serializeList(value), page: null }), [update]);
  const setEquipment = useCallback(
    (value: ExerciseEquipment[]) => update({ equipment: serializeList(value), page: null }),
    [update],
  );
  const setCategory = useCallback(
    (value: ExerciseCategory[]) => update({ category: serializeList(value), page: null }),
    [update],
  );
  const setOwner = useCallback(
    (value: ExerciseVisibility[]) => update({ owner: serializeList(value), page: null }),
    [update],
  );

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
        next.delete('page');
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
