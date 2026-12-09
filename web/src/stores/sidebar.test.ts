import { beforeEach, expect, it } from 'vitest';
import { useSidebarStore } from '@/stores/sidebar';

beforeEach(() => useSidebarStore.setState({ autoCollapseRequested: false, sessionOverride: null }));

it('clears the manual override when the auto-collapse request is released', () => {
  const store = useSidebarStore.getState();
  store.requestAutoCollapse();
  store.setSessionOverride(false);
  expect(useSidebarStore.getState().sessionOverride).toBe(false);

  store.releaseAutoCollapse();
  expect(useSidebarStore.getState()).toMatchObject({ autoCollapseRequested: false, sessionOverride: null });
});
