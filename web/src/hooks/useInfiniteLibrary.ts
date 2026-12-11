import { useEffect, type RefObject } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';

interface InfiniteLibraryOptions<TPage extends { totalCount: number }> {
  /** Starts with the entity's list prefix, then `'infinite'`, so list invalidation matches and a paged key never collides. */
  queryKey: readonly unknown[];
  pageSize: number;
  /** Fetches one 1-based page. */
  fetchPage: (page: number) => Promise<TPage>;
  enabled?: boolean;
  retry?: (failureCount: number, error: unknown) => boolean;
}

/** A library list that loads one more page each time the caller asks, until `totalCount` is covered. */
export function useInfiniteLibraryQuery<TPage extends { totalCount: number }>({
  queryKey,
  pageSize,
  fetchPage,
  enabled,
  retry,
}: InfiniteLibraryOptions<TPage>) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => (allPages.length * pageSize < lastPage.totalCount ? allPages.length + 1 : undefined),
    // A new search or filter keeps the current rows on screen until its first page lands, so cards (and a popover
    // open on one) are not unmounted in between.
    placeholderData: keepPreviousData,
    enabled,
    // An explicit `retry: undefined` would override the client default and fall back to TanStack's 3 retries.
    ...(retry === undefined ? {} : { retry }),
  });
  // The kept rows belong to the previous search: their next page must not be asked for under the new one.
  return { ...query, hasNextPage: query.hasNextPage && !query.isPlaceholderData };
}

/** The total the first page reports; every page carries the same one. */
export function firstPageTotal(data: { pages: { totalCount: number }[] } | undefined): number | undefined {
  return data?.pages[0]?.totalCount;
}

/** Scrolls the list back to the top whenever `resetKey` changes (a new search or filter starts at page one). */
export function useScrollTopOnChange(scrollRef: RefObject<HTMLElement | null>, resetKey: string): void {
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [scrollRef, resetKey]);
}
