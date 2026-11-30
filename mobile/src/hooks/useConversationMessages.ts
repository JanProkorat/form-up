import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { conversationMessagesQueryKey, fetchMessagesPage, flattenMessagePages } from '@/api/conversations';
import { useAuthStore } from '@/stores/auth';

/**
 * Messages of one chat, newest first, paged. `messages` is every loaded page flattened (stable until the
 * data changes); `firstPageIds` are the newest page's ids. `loadOlder` requests the next page once no
 * other fetch is running, so it never cancels a refetch. Realtime events refetch; nothing is appended locally.
 */
export function useConversationMessages(conversationId: string) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const query = useInfiniteQuery({
    queryKey: conversationMessagesQueryKey(conversationId),
    queryFn: ({ pageParam, signal }) => fetchMessagesPage(conversationId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor ?? undefined,
    enabled: isAuthenticated && conversationId.length > 0,
    retry: 1,
  });

  const pages = query.data?.pages;
  const messages = useMemo(() => (pages ? flattenMessagePages(pages) : undefined), [pages]);
  const firstPageIds = useMemo(
    () => new Set((pages?.[0]?.items ?? []).flatMap((message) => (message.id ? [message.id] : []))),
    [pages],
  );

  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = query;
  const pageCount = pages?.length ?? 0;
  // Page count when older messages were requested; null when nothing is pending.
  const wantsOlder = useRef<number | null>(null);
  const loadOlder = useCallback(() => {
    if (wantsOlder.current !== null) return;
    wantsOlder.current = pageCount;
    // Setting a ref re-renders nothing, so fetch right away when idle; otherwise the effect waits for the fetch to settle.
    if (hasNextPage && !isFetching) void fetchNextPage();
  }, [pageCount, hasNextPage, isFetching, fetchNextPage]);

  // The request stays pending until its page lands, so a skipped or cancelled fetch is retried.
  useEffect(() => {
    if (wantsOlder.current === null) return;
    // A failed page drops the request too; the next scroll to the top retries.
    if (!hasNextPage || pageCount > wantsOlder.current || (isFetchNextPageError && !isFetching)) {
      wantsOlder.current = null;
      return;
    }
    if (!isFetching) void fetchNextPage();
  }, [hasNextPage, isFetching, isFetchNextPageError, pageCount, fetchNextPage]);

  return { ...query, messages, firstPageIds, loadOlder };
}

/** Refetches the open chat's messages. */
export function useRefreshConversationMessages(conversationId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: conversationMessagesQueryKey(conversationId) }),
    [queryClient, conversationId],
  );
}
