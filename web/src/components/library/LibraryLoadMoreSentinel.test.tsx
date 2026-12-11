import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import LibraryLoadMoreSentinel from '@/components/library/LibraryLoadMoreSentinel';
import { installIntersectionObserver, intersectAll, liveObservers, uninstallIntersectionObserver } from '@/test/intersectionObserver';

const scrollRef = { current: null };

describe('LibraryLoadMoreSentinel', () => {
  afterEach(uninstallIntersectionObserver);

  it('asks for the next page when it scrolls into view, with the panel as root', () => {
    installIntersectionObserver();
    const onLoadMore = vi.fn();
    const root = document.createElement('div');
    render(<LibraryLoadMoreSentinel hasNextPage isFetchingNextPage={false} onLoadMore={onLoadMore} scrollRef={{ current: root }} />);

    expect(liveObservers()[0]?.root).toBe(root);
    expect(onLoadMore).not.toHaveBeenCalled();
    act(() => intersectAll());
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('shows a loading row while a page loads and does not ask again', () => {
    installIntersectionObserver();
    const onLoadMore = vi.fn();
    render(<LibraryLoadMoreSentinel hasNextPage isFetchingNextPage onLoadMore={onLoadMore} scrollRef={scrollRef} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    act(() => intersectAll());
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it('renders nothing and watches nothing once the list is complete', () => {
    installIntersectionObserver();
    const { container } = render(
      <LibraryLoadMoreSentinel hasNextPage={false} isFetchingNextPage={false} onLoadMore={vi.fn()} scrollRef={scrollRef} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(liveObservers()).toHaveLength(0);
  });

  it('falls back to a Load more button without IntersectionObserver', async () => {
    const onLoadMore = vi.fn();
    render(<LibraryLoadMoreSentinel hasNextPage isFetchingNextPage={false} onLoadMore={onLoadMore} scrollRef={scrollRef} />);

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('stops asking on scroll after a failed page and offers the button', async () => {
    installIntersectionObserver();
    const onLoadMore = vi.fn();
    render(<LibraryLoadMoreSentinel hasNextPage isFetchingNextPage={false} failed onLoadMore={onLoadMore} scrollRef={scrollRef} />);

    act(() => intersectAll());
    expect(onLoadMore).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
