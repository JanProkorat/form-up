import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { TrainingSession, TrainingTemplateWeek, TrainingWorkout } from '@/api/generated';
import {
  addSession as addSessionOp,
  addWeek as addWeekOp,
  addWorkoutToSession as addWorkoutOp,
  applyTemplateByDay as applyTemplateByDayOp,
  applyTemplateWeeks as applyTemplateWeeksOp,
  clearWeek as clearWeekOp,
  copyDay as copyDayOp,
  copyLastWeek as copyLastWeekOp,
  copyWeek as copyWeekOp,
  moveDay as moveDayOp,
  type CopyMode,
  copySession as copySessionOp,
  deleteWeek as deleteWeekOp,
  duplicateWeek as duplicateWeekOp,
  insertWeek as insertWeekOp,
  moveWeek as moveWeekOp,
  docSignature,
  editorReducer,
  initialState,
  locateSession,
  moveSession as moveSessionOp,
  reorderSession as reorderSessionOp,
  newDraftSessionId,
  type ApplyMode,
  type CapReason,
  type OpResult,
  type SessionDraftTarget,
  type TemplateDoc,
} from '@/components/training/templates/editor/templateEditorModel';

export type EditorView = 'program' | 'day';

/** A day of the Program grid picked as the target of library "+". */
export interface SelectedDay {
  weekNumber: number;
  dayOfWeek: number;
}

export interface TemplateEditorState {
  doc: TemplateDoc;
  /** The week tree, for convenience: `doc.weeks`. */
  weeks: TemplateDoc['weeks'];
  /** True when the document differs from the last saved version. */
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Applies a change as one undo step, or merges it into the previous step when `coalesceKey` repeats. */
  edit: (update: (doc: TemplateDoc) => TemplateDoc, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Records a successful save: `saved` is the server's copy, `sent` the document that was sent. */
  markSaved: (saved: TemplateDoc, sent: TemplateDoc) => void;

  /** Program grid or Day view. View state is not part of undo. */
  view: EditorView;
  /** Switches the view; the Day view opens on the day picked in the grid, if any. */
  setView: (view: EditorView) => void;
  /** The week and day the Day view shows. Always a week of the document. */
  dayPosition: SelectedDay;
  /** Moves the Day view to another week and day, dropping an unfinished new session. */
  goToDay: (weekNumber: number, dayOfWeek: number) => void;
  /** The session whose popover is open on the Program grid, or null. */
  selectedSessionId: string | null;
  /** Opens the popover of a session of the Program grid; opening the open one closes it. */
  openSession: (sessionId: string) => void;
  closeSession: () => void;
  /** Opens the Day view on a session's day; with `editBlock` that block opens in edit mode. */
  openDayOf: (sessionId: string, editBlock?: number) => void;
  /** A block of a session the Day view opens in edit mode once, set by the popover's edit icon. */
  pendingEdit: { sessionId: string; blockIndex: number } | null;
  clearPendingEdit: () => void;
  /** The session the coach touched last on the shown day: library "+" adds to it. */
  activeSessionId: string | null;
  activateSession: (sessionId: string | null) => void;
  /** A new session the Day view is building; it joins `weeks` with its first block. */
  draft: SessionDraftTarget | null;
  /** "+" on an empty day, or "Add session": opens the Day view on a new session that is not in `weeks` yet. */
  startCustomSession: (weekNumber: number, dayOfWeek: number) => void;
  /** Puts the draft's session into `weeks` with its first block. Returns false when a cap refuses it. */
  commitDraft: (session: TrainingSession) => boolean;
  /** Puts a session at the place of another session of the same day. */
  reorderSession: (sessionId: string, beforeSessionId: string) => void;

  // Each action returns whether it changed the document; a refused one reports through `onRefused`.
  /** `at` is the insertion index among the day's sessions; none means the end. */
  addSession: (weekNumber: number, dayOfWeek: number, session: TrainingSession, at?: number) => boolean;
  /** `at` counts the day's other sessions, not the moved one; moving onto its own slot is not an edit. */
  moveSession: (sessionId: string, weekNumber: number, dayOfWeek: number, at?: number) => boolean;
  copySession: (sessionId: string, weekNumber: number, dayOfWeek: number, at?: number) => boolean;
  addWorkoutToSession: (sessionId: string, workout: TrainingWorkout) => boolean;
  addWeek: () => boolean;
  /** Appends a copy of the last week, optionally with one progression step. */
  copyLastWeek: (progression: boolean) => boolean;
  /** Inserts an empty week at a 0-based position. */
  insertWeek: (at: number) => boolean;
  duplicateWeek: (weekNumber: number) => boolean;
  clearWeek: (weekNumber: number) => boolean;
  deleteWeek: (weekNumber: number) => boolean;
  moveWeek: (fromWeekNumber: number, toWeekNumber: number) => boolean;
  /** Moves a weekday in every week, shifting the ones between. */
  moveDay: (fromDay: number, toDay: number) => boolean;
  /** Copies a weekday onto another in every week; returns the weeks left out by the 14-session cap. */
  copyDay: (fromDay: number, toDay: number, mode: CopyMode) => number[];
  /** Copies a week onto another. */
  copyWeek: (fromWeekNumber: number, toWeekNumber: number, mode: CopyMode) => boolean;
  /** Copies a template's weeks from a week on, against the latest document. */
  applyTemplateWeeks: (weekNumber: number, source: readonly TrainingTemplateWeek[]) => boolean;
  /** Lays a template's sessions over this one day by day, against the latest document, as one undo step. */
  applyTemplateByDay: (source: readonly TrainingTemplateWeek[], mode: ApplyMode) => boolean;
  /** The latest document, also while a fetch started before an edit is still pending. */
  getDoc: () => TemplateDoc;
  /** The day library "+" adds to, or null. Editor-local: not in undo. Cleared when its week goes away. */
  selectedDay: SelectedDay | null;
  /** Selects a day, or clears the selection when it is the selected one. */
  toggleDay: (weekNumber: number, dayOfWeek: number) => void;
}

interface Options {
  /** Called when a change would break a validator cap and was not applied. */
  onRefused?: (reason: CapReason) => void;
}

/** The first day that holds a session, else Monday of the first week. */
function firstShownDay(doc: TemplateDoc): SelectedDay {
  for (const week of doc.weeks) {
    const day = (week.days ?? []).find((candidate) => (candidate.sessions?.length ?? 0) > 0);
    if (day) {
      return { weekNumber: week.weekNumber ?? 1, dayOfWeek: day.dayOfWeek ?? 1 };
    }
  }
  return { weekNumber: doc.weeks[0]?.weekNumber ?? 1, dayOfWeek: 1 };
}

/** Local editing state for a training template: a capped snapshot undo stack, the saved baseline and the view state. */
export function useTemplateEditorState(initial: TemplateDoc, { onRefused }: Options = {}): TemplateEditorState {
  const [state, dispatch] = useReducer(editorReducer, initial, initialState);
  const [view, setViewState] = useState<EditorView>('program');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SessionDraftTarget | null>(null);
  const [pickedDay, setPickedDay] = useState<SelectedDay | null>(null);
  const [shownDay, setShownDay] = useState<SelectedDay>(() => firstShownDay(initial));
  const [pendingEdit, setPendingEdit] = useState<TemplateEditorState['pendingEdit']>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const dirty = useMemo(() => docSignature(state.doc) !== state.baselineSignature, [state.doc, state.baselineSignature]);

  // Library drops resolve after a fetch: the latest document is read here, not from the render that started the drop.
  const docRef = useRef(state.doc);
  const refusedRef = useRef(onRefused);
  useEffect(() => {
    docRef.current = state.doc;
    refusedRef.current = onRefused;
  });

  const edit = useCallback<TemplateEditorState['edit']>((update, coalesceKey) => {
    dispatch({ type: 'edit', update, coalesceKey: coalesceKey ?? null });
  }, []);
  // A week can change its number or vanish under an undo, redo or week operation, so those clear the pick.
  const undo = useCallback(() => {
    setPickedDay(null);
    dispatch({ type: 'undo' });
  }, []);
  const redo = useCallback(() => {
    setPickedDay(null);
    dispatch({ type: 'redo' });
  }, []);
  const markSaved = useCallback<TemplateEditorState['markSaved']>((saved, sent) => dispatch({ type: 'saved', baseline: saved, sent }), []);

  const apply = useCallback((run: (doc: TemplateDoc) => OpResult): boolean => {
    const result = run(docRef.current);
    if (!result.ok) {
      refusedRef.current?.(result.reason);
      return false;
    }
    if (result.doc === docRef.current) {
      return false;
    }
    docRef.current = result.doc;
    dispatch({ type: 'edit', update: () => result.doc, coalesceKey: null });
    return true;
  }, []);

  const addSession = useCallback<TemplateEditorState['addSession']>(
    (weekNumber, dayOfWeek, session, at) => apply((doc) => addSessionOp(doc, weekNumber, dayOfWeek, session, at)),
    [apply],
  );
  const moveSession = useCallback<TemplateEditorState['moveSession']>(
    (sessionId, weekNumber, dayOfWeek, at) => apply((doc) => moveSessionOp(doc, sessionId, weekNumber, dayOfWeek, at)),
    [apply],
  );
  const copySession = useCallback<TemplateEditorState['copySession']>(
    (sessionId, weekNumber, dayOfWeek, at) => apply((doc) => copySessionOp(doc, sessionId, weekNumber, dayOfWeek, at)),
    [apply],
  );
  const addWorkoutToSession = useCallback<TemplateEditorState['addWorkoutToSession']>(
    (sessionId, workout) => apply((doc) => addWorkoutOp(doc, sessionId, workout)),
    [apply],
  );
  const addWeek = useCallback(() => apply(addWeekOp), [apply]);
  const copyLastWeek = useCallback<TemplateEditorState['copyLastWeek']>((progression) => apply((doc) => copyLastWeekOp(doc, progression)), [apply]);
  const insertWeek = useCallback<TemplateEditorState['insertWeek']>(
    (at) => {
      setPickedDay(null);
      return apply((doc) => insertWeekOp(doc, at));
    },
    [apply],
  );
  const duplicateWeek = useCallback<TemplateEditorState['duplicateWeek']>((weekNumber) => apply((doc) => duplicateWeekOp(doc, weekNumber)), [apply]);
  const clearWeek = useCallback<TemplateEditorState['clearWeek']>((weekNumber) => apply((doc) => clearWeekOp(doc, weekNumber)), [apply]);
  const deleteWeek = useCallback<TemplateEditorState['deleteWeek']>(
    (weekNumber) => {
      setPickedDay(null);
      return apply((doc) => deleteWeekOp(doc, weekNumber));
    },
    [apply],
  );
  const moveWeek = useCallback<TemplateEditorState['moveWeek']>(
    (from, to) => {
      setPickedDay(null);
      return apply((doc) => moveWeekOp(doc, from, to));
    },
    [apply],
  );
  const moveDay = useCallback<TemplateEditorState['moveDay']>((from, to) => apply((doc) => moveDayOp(doc, from, to)), [apply]);
  const copyDay = useCallback<TemplateEditorState['copyDay']>(
    (from, to, mode) => {
      const result = copyDayOp(docRef.current, from, to, mode);
      apply(() => ({ ok: true, doc: result.doc }));
      return result.skipped;
    },
    [apply],
  );
  const copyWeek = useCallback<TemplateEditorState['copyWeek']>((from, to, mode) => apply((doc) => copyWeekOp(doc, from, to, mode)), [apply]);
  const applyTemplateWeeks = useCallback<TemplateEditorState['applyTemplateWeeks']>(
    (weekNumber, source) => apply((doc) => applyTemplateWeeksOp(doc, weekNumber, source)),
    [apply],
  );
  const applyTemplateByDay = useCallback<TemplateEditorState['applyTemplateByDay']>(
    (source, mode) => apply((doc) => applyTemplateByDayOp(doc, source, mode)),
    [apply],
  );
  const getDoc = useCallback(() => docRef.current, []);
  const toggleDay = useCallback((weekNumber: number, dayOfWeek: number) => {
    setPickedDay((current) => (current?.weekNumber === weekNumber && current.dayOfWeek === dayOfWeek ? null : { weekNumber, dayOfWeek }));
  }, []);
  // The pick is dropped when its week is gone, whatever removed it.
  const selectedDay = pickedDay && state.doc.weeks.some((week) => week.weekNumber === pickedDay.weekNumber) ? pickedDay : null;

  // The shown week can vanish under an undo or a week operation: fall back to the first week.
  const dayPosition: SelectedDay = state.doc.weeks.some((week) => week.weekNumber === shownDay.weekNumber)
    ? shownDay
    : { weekNumber: state.doc.weeks[0]?.weekNumber ?? 1, dayOfWeek: shownDay.dayOfWeek };

  const setView = useCallback(
    (next: EditorView) => {
      setViewState(next);
      setSelectedSessionId(null);
      setDraft(null);
      setActiveSessionId(null);
      if (next === 'day' && pickedDay) {
        setShownDay(pickedDay);
      }
    },
    [pickedDay],
  );
  const goToDay = useCallback((weekNumber: number, dayOfWeek: number) => {
    setShownDay({ weekNumber, dayOfWeek });
    setDraft(null);
    setActiveSessionId(null);
  }, []);
  const openSession = useCallback((sessionId: string) => {
    setSelectedSessionId((current) => (current === sessionId ? null : sessionId));
  }, []);
  const closeSession = useCallback(() => setSelectedSessionId(null), []);
  const openDayOf = useCallback(
    (sessionId: string, editBlock?: number) => {
      const found = locateSession(docRef.current, sessionId);
      if (!found) {
        return;
      }
      setShownDay({ weekNumber: found.weekNumber, dayOfWeek: found.dayOfWeek });
      setSelectedSessionId(null);
      setDraft(null);
      setActiveSessionId(sessionId);
      setPendingEdit(editBlock === undefined ? null : { sessionId, blockIndex: editBlock });
      setViewState('day');
    },
    [],
  );
  const clearPendingEdit = useCallback(() => setPendingEdit(null), []);
  const startCustomSession = useCallback((weekNumber: number, dayOfWeek: number) => {
    setShownDay({ weekNumber, dayOfWeek });
    setDraft({ weekNumber, dayOfWeek, sessionId: newDraftSessionId() });
    setSelectedSessionId(null);
    setActiveSessionId(null);
    setViewState('day');
  }, []);
  const commitDraft = useCallback(
    (session: TrainingSession): boolean => {
      if (!draft) {
        return false;
      }
      const placed = addSession(draft.weekNumber, draft.dayOfWeek, { ...session, sessionId: draft.sessionId });
      if (placed) {
        setActiveSessionId(draft.sessionId);
        setDraft(null);
      }
      return placed;
    },
    [draft, addSession],
  );
  const reorderSession = useCallback<TemplateEditorState['reorderSession']>(
    (sessionId, beforeSessionId) => {
      apply((doc) => ({ ok: true, doc: reorderSessionOp(doc, sessionId, beforeSessionId) }));
    },
    [apply],
  );

  return {
    doc: state.doc,
    weeks: state.doc.weeks,
    dirty,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    edit,
    undo,
    redo,
    markSaved,
    view,
    setView,
    dayPosition,
    goToDay,
    selectedSessionId,
    openSession,
    closeSession,
    openDayOf,
    pendingEdit,
    clearPendingEdit,
    activeSessionId,
    activateSession: setActiveSessionId,
    draft,
    startCustomSession,
    commitDraft,
    reorderSession,
    addSession,
    moveSession,
    copySession,
    addWorkoutToSession,
    addWeek,
    copyLastWeek,
    insertWeek,
    duplicateWeek,
    clearWeek,
    deleteWeek,
    moveWeek,
    moveDay,
    copyDay,
    copyWeek,
    applyTemplateWeeks,
    applyTemplateByDay,
    getDoc,
    selectedDay,
    toggleDay,
  };
}
