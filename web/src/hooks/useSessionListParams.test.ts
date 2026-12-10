import { createElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ExerciseDifficulty, MuscleGroup, SessionOwnerTab } from '@/api/generated';
import { SESSIONS_PAGE_SIZE, useSessionListParams } from '@/hooks/useSessionListParams';

function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: [url] }, children);
  return renderHook(() => ({ params: useSessionListParams(), location: useLocation() }), { wrapper });
}

describe('useSessionListParams', () => {
  it('reads the filters from the URL and ignores values it does not know', () => {
    const { result } = setup('/sessions?q=push&tab=mine&body=Chest&level=Advanced&time=from31to45&format=Nope&page=3');

    expect(result.current.params.filters).toEqual({
      search: 'push',
      owner: SessionOwnerTab.Mine,
      bodyPart: [MuscleGroup.Chest],
      format: [],
      level: [ExerciseDifficulty.Advanced],
      time: ['from31to45'],
      page: 3,
      pageSize: SESSIONS_PAGE_SIZE,
    });
  });

  it('reads comma-joined lists and drops unknown items one by one', () => {
    const { result } = setup('/sessions?body=Chest,Nope,Back,Chest&level=Beginner,Advanced');

    expect(result.current.params.filters.bodyPart).toEqual([MuscleGroup.Chest, MuscleGroup.Back]);
    expect(result.current.params.filters.level).toEqual([ExerciseDifficulty.Beginner, ExerciseDifficulty.Advanced]);
  });

  it('drops the page when a filter or the tab changes, and clears every filter but the tab', () => {
    const { result } = setup('/sessions?tab=public&page=4&level=Beginner&time=over60');

    act(() => result.current.params.setLevel([ExerciseDifficulty.Beginner, ExerciseDifficulty.Advanced]));
    expect(result.current.location.search).toBe('?tab=public&level=Beginner%2CAdvanced&time=over60');

    act(() => result.current.params.setPage(2));
    expect(result.current.location.search).toContain('page=2');

    act(() => result.current.params.setOwner(SessionOwnerTab.All));
    expect(result.current.location.search).not.toContain('page=');
    expect(result.current.location.search).not.toContain('tab=');

    act(() => result.current.params.clearFilters());
    expect(result.current.location.search).toBe('');
  });
});
