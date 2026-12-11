import { useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** The last page request failed: stop asking on scroll and offer the button instead. */
  failed?: boolean;
  onLoadMore: () => void;
  /** The list's scrolling container: the observer's root, so only the panel's own scroll counts. */
  scrollRef: RefObject<HTMLElement | null>;
}

/**
 * Sits after the last row and asks for the next page when it scrolls into view. Renders nothing once the list is
 * complete. Where IntersectionObserver does not exist it shows a "Load more" button instead.
 */
export default function LibraryLoadMoreSentinel({ hasNextPage, isFetchingNextPage, failed = false, onLoadMore, scrollRef }: Props) {
  const { t } = useTranslation();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);
  const supported = typeof IntersectionObserver !== 'undefined';

  useEffect(() => {
    const element = sentinelRef.current;
    // While a page is loading the observer is dropped; it is rebuilt after, so a sentinel that is still
    // in view (a short page) fires again and the next page follows.
    if (!supported || !element || !hasNextPage || isFetchingNextPage || failed) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { root: scrollRef.current, rootMargin: '0px 0px 160px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [supported, hasNextPage, isFetchingNextPage, failed, scrollRef]);

  if (!hasNextPage) {
    return null;
  }

  return (
    <div ref={sentinelRef} data-testid="library-load-more" className="flex min-h-9 items-center justify-center py-2">
      {isFetchingNextPage ? (
        <span role="status" className="inline-flex items-center gap-2 text-meta text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t('common.loading')}
        </span>
      ) : (
        (!supported || failed) && (
          <Button type="button" variant="outline" size="sm" onClick={onLoadMore}>
            {t('library.loadMore')}
          </Button>
        )
      )}
    </div>
  );
}
