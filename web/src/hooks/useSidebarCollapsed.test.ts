import { createElement, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAutoCollapseSidebar } from '@/hooks/useAutoCollapseSidebar';
import { SIDEBAR_COLLAPSED_KEY, useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { useSidebarStore } from '@/stores/sidebar';

const wrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);

describe('useSidebarCollapsed with auto-collapse', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useSidebarStore.setState({ autoCollapseRequested: false, sessionOverride: null });
  });

  it('collapses while a screen requests it and restores the saved choice on leaving', () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '0');
    const shell = renderHook(() => useSidebarCollapsed(), { wrapper });
    expect(shell.result.current.collapsed).toBe(false);

    const editor = renderHook(() => useAutoCollapseSidebar(), { wrapper });
    expect(shell.result.current.collapsed).toBe(true);

    editor.unmount();
    expect(shell.result.current.collapsed).toBe(false);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('0');
  });

  it('keeps a sidebar that was already collapsed collapsed after leaving', () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '1');
    const shell = renderHook(() => useSidebarCollapsed(), { wrapper });

    const editor = renderHook(() => useAutoCollapseSidebar(), { wrapper });
    editor.unmount();

    expect(shell.result.current.collapsed).toBe(true);
  });

  it('lets the user expand by hand inside the editor without saving it', () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '0');
    const shell = renderHook(() => useSidebarCollapsed(), { wrapper });
    const editor = renderHook(() => useAutoCollapseSidebar(), { wrapper });

    act(() => shell.result.current.toggle());
    expect(shell.result.current.collapsed).toBe(false);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('0');

    editor.unmount();
    expect(shell.result.current.collapsed).toBe(false);
  });

  it('persists a toggle outside the editor as before', () => {
    const shell = renderHook(() => useSidebarCollapsed(), { wrapper });
    act(() => shell.result.current.toggle());
    expect(shell.result.current.collapsed).toBe(true);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');
  });
});
