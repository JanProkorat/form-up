import { createElement, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SIDEBAR_COLLAPSED_KEY, useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';

const wrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);

describe('useSidebarCollapsed', () => {
  beforeEach(() => window.localStorage.clear());

  it('persists a toggle', () => {
    const shell = renderHook(() => useSidebarCollapsed(), { wrapper });
    act(() => shell.result.current.toggle());
    expect(shell.result.current.collapsed).toBe(true);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');
  });
});
