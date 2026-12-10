import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QuestionnaireType } from '@/api/questionnaires';
import { parseEnumList, serializeList } from '@/lib/list-param-values';

export const FORMS_PAGE_SIZE = 25;

const VALID_TYPES: readonly string[] = Object.values(QuestionnaireType);

export interface FormListFilters {
  search: string;
  /** Empty means every type. */
  type: QuestionnaireType[];
  page: number;
  pageSize: number;
}

export interface UseFormListParamsResult {
  filters: FormListFilters;
  /** Sets the search text. Uses `replace` so Back doesn't walk one step per keystroke; resets page to 1. */
  setSearch: (value: string) => void;
  setType: (type: QuestionnaireType[]) => void;
  setPage: (page: number) => void;
  /** Clears the search and the type filter. */
  clearFilters: () => void;
}

type UrlPatch = Partial<Record<'q' | 'type' | 'page', string | null>>;

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

/** Owns the Forms list's filter state in the URL: `q`, `type`, `page`. Mirrors `useRecipeListParams`. */
export function useFormListParams(): UseFormListParamsResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<FormListFilters>(
    () => ({
      search: searchParams.get('q') ?? '',
      type: parseEnumList<QuestionnaireType>(searchParams.get('type'), VALID_TYPES),
      page: parsePage(searchParams.get('page')),
      pageSize: FORMS_PAGE_SIZE,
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

  const setSearch = useCallback(
    (value: string) => {
      update({ q: value || null, page: null }, { replace: true });
    },
    [update],
  );

  const setType = useCallback(
    (type: QuestionnaireType[]) => {
      update({ type: serializeList(type), page: null });
    },
    [update],
  );

  const setPage = useCallback(
    (page: number) => {
      update({ page: page > 1 ? String(page) : null });
    },
    [update],
  );

  const clearFilters = useCallback(() => {
    update({ q: null, type: null, page: null });
  }, [update]);

  return { filters, setSearch, setType, setPage, clearFilters };
}
