import { useCallback, useEffect, useState } from 'react';
import { useSidebarStore } from '@/stores/sidebar';

export const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

function readStored(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStored(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Storage unavailable (private mode, quota): the choice just isn't remembered.
  }
}

/**
 * Collapsed/expanded state of the app sidebar: one choice, remembered per browser, used on every route.
 * While a screen requests auto-collapse, manual toggles stay in memory and the saved choice is untouched.
 */
export function useSidebarCollapsed() {
  const [stored, setStored] = useState(readStored);
  const autoCollapseRequested = useSidebarStore((s) => s.autoCollapseRequested);
  const sessionOverride = useSidebarStore((s) => s.sessionOverride);

  // After a release, reflect what storage holds.
  useEffect(() => {
    if (!autoCollapseRequested) setStored(readStored());
  }, [autoCollapseRequested]);

  const collapsed = sessionOverride ?? (stored || autoCollapseRequested);

  const toggle = useCallback(() => {
    if (autoCollapseRequested) {
      useSidebarStore.getState().setSessionOverride(!collapsed);
      return;
    }
    setStored(!collapsed);
    writeStored(!collapsed);
  }, [autoCollapseRequested, collapsed]);

  return { collapsed, toggle };
}
