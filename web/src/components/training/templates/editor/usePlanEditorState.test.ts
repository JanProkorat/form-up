import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TrainingSession } from '@/api/generated';
import type { WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { usePlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';

const session = (sessionId: string): TrainingSession => ({ sessionId, name: sessionId, workouts: [], standaloneExercises: [] });

function renderState() {
  const doc: WeeksDoc = { name: 'Plan', description: '', trainingDays: [], weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [session('A'), session('B')] }, { dayOfWeek: 2, sessions: [session('C'), session('D')] }] }] };
  const { result } = renderHook(() => usePlanEditorState(doc));
  const names = (day: number) => result.current.weeks[0]?.days?.find((candidate) => candidate.dayOfWeek === day)?.sessions?.map((item) => item.name);
  return { result, names };
}

describe('usePlanEditorState, a drop while a session is still unnamed', () => {
  it('lands where it was dropped, although the unnamed session above it goes away', () => {
    const { result, names } = renderState();
    act(() => void result.current.addUnnamedSession(1, 1, session('U'), 0));
    expect(names(1)).toEqual(['', 'A', 'B']);

    // Dropped between the unnamed session and A.
    act(() => void result.current.addSession(1, 1, session('N'), 1));
    expect(names(1)).toEqual(['N', 'A', 'B']);
  });

  it('keeps the slot on another day and above the unnamed session', () => {
    const { result, names } = renderState();
    act(() => void result.current.addUnnamedSession(1, 1, session('U'), 1));
    act(() => void result.current.addSession(1, 2, session('N'), 1));
    expect(names(2)).toEqual(['C', 'N', 'D']);

    act(() => void result.current.addUnnamedSession(1, 1, session('U2'), 2));
    act(() => void result.current.addSession(1, 1, session('M'), 0));
    expect(names(1)).toEqual(['M', 'A', 'B']);
  });

  it('corrects the slot of a copied session too', () => {
    const { result, names } = renderState();
    act(() => void result.current.addUnnamedSession(1, 1, session('U'), 0));
    act(() => void result.current.copySession('C', 1, 1, 2));
    expect(names(1)).toEqual(['A', 'C', 'B']);
  });
});
