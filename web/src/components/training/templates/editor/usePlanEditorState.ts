import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { TrainingSession, TrainingWorkout } from '@/api/generated';
import {
  addSession as addSessionOp,
  addWeek as addWeekOp,
  addWorkoutToSession as addWorkoutOp,
  clearWeek as clearWeekOp,
  copyDay as copyDayOp,
  copyLastWeek as copyLastWeekOp,
  copyWeek as copyWeekOp,
  dayOf,
  moveDay as moveDayOp,
  type CopyMode,
  type LockSkips,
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
  removeSession as removeSessionOp,
  reorderSession as reorderSessionOp,
  newDraftSessionId,
  type CapReason,
  type OpResult,
  type SessionDraftTarget,
  type TemplateDoc,
  type WeeksDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import type { PlanFields } from '@/components/training/sessions/editor/sessionEditorModel';
import { replaceSession } from '@/components/training/templates/editor/templateSessionAdapter';

export type EditorView = 'program' | 'day';

/** A day of the Program grid picked as the target of library "+". */
export interface SelectedDay {
  weekNumber: number;
  dayOfWeek: number;
}

export interface PlanEditorState<D extends WeeksDoc = TemplateDoc> {
  doc: D;
  /** The week tree, for convenience: `doc.weeks`. */
  weeks: D['weeks'];
  /** True when the document differs from the last saved version. */
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /**
   * Applies a change as one undo step, or merges it into the previous step when `coalesceKey` repeats. Returns false
   * when a lock refuses it.
   */
  edit: (update: (doc: D) => D, coalesceKey?: string) => boolean;
  undo: () => void;
  redo: () => void;
  /** Records a successful save: `saved` is the server's copy, `sent` the document that was sent. */
  markSaved: (saved: D, sent: D) => void;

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
  /** A session a drop just created without a name: its popover or panel asks for one. Null when none. */
  namingSessionId: string | null;
  /** Adds a dropped session with an empty name and opens it so the coach names it. */
  addUnnamedSession: (weekNumber: number, dayOfWeek: number, session: TrainingSession, at?: number) => boolean;
  /** Sets a session's name; typing into the field coalesces into one undo step. */
  renameSession: (sessionId: string, name: string) => void;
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
  /** Copies a weekday onto another in every week; returns the weeks left out, by the 14-session cap or a lock. */
  copyDay: (fromDay: number, toDay: number, mode: CopyMode) => { full: number[]; locked: number[] };
  /** Copies a week onto another. */
  copyWeek: (fromWeekNumber: number, toWeekNumber: number, mode: CopyMode) => boolean;
  /** Puts `next` in place as one undo step, past every lock: for undoing a change a lock refused. */
  replace: (next: D) => void;
  /** Whether the latest document differs from the saved one, also before the next render. */
  isDirty: () => boolean;
  /** The latest document, also while a fetch started before an edit is still pending. */
  getDoc: () => D;
  /** Why the week guard refuses this change, or undefined. Ask before animating it. */
  blockedReason: (change: (doc: D) => OpResult<D>) => string | undefined;
  /** The day library "+" adds to, or null. Editor-local: not in undo. Cleared when its week goes away. */
  selectedDay: SelectedDay | null;
  /** Selects a day, or clears the selection when it is the selected one. */
  toggleDay: (weekNumber: number, dayOfWeek: number) => void;
}

interface Options<D extends WeeksDoc> {
  /** Called when a change would break a validator cap and was not applied. */
  onRefused?: (reason: CapReason) => void;
  /** What copies of a session carry; a template drops the plan fields. */
  planFields?: PlanFields;
  /** Why a change to the weeks is not allowed, or undefined; applies to edits, undo and redo. */
  guard?: (before: D, after: D) => string | undefined;
  onBlocked?: (reason: string) => void;
  /** Set for a plan with locks: every change, undo and redo then respects them. */
  lock?: LockRules<D>;
  /** Set when nothing may change at all: called instead of applying a change. */
  frozen?: () => void;
}

export interface LockRules<D extends WeeksDoc> {
  /** Why the step from `before` to `after` touches something locked, or undefined. */
  check: (before: D, after: D) => string | undefined;
  /** Why an undo or redo from `current` to `target` cannot be pinned, or undefined. */
  history: (current: D, target: D) => string | undefined;
  /** The undo or redo target with everything locked kept as it is now. */
  pin: (current: D, target: D) => D;
  skips: LockSkips;
}

/** The first day that holds a session, else Monday of the first week. */
function firstShownDay(doc: WeeksDoc): SelectedDay {
  for (const week of doc.weeks) {
    const day = (week.days ?? []).find((candidate) => (candidate.sessions?.length ?? 0) > 0);
    if (day) {
      return { weekNumber: week.weekNumber ?? 1, dayOfWeek: day.dayOfWeek ?? 1 };
    }
  }
  return { weekNumber: doc.weeks[0]?.weekNumber ?? 1, dayOfWeek: 1 };
}

/** Corrects a slot of a day that was worked out before a session left that day. */
type SlotFix = (weekNumber: number, dayOfWeek: number, at: number | undefined) => number | undefined;
const KEEP_SLOT: SlotFix = (_week, _day, at) => at;

function daySessionIds(doc: WeeksDoc, weekNumber: number, dayOfWeek: number): (string | undefined)[] {
  const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  return ((week && dayOf(week, dayOfWeek)?.sessions) ?? []).map((session) => session.sessionId);
}

/** Local editing state of an editable document: a capped snapshot undo stack, the saved baseline and the view state. */
export function usePlanEditorState<D extends WeeksDoc>(
  initial: D,
  { onRefused, planFields = 'drop', guard, onBlocked, lock, frozen }: Options<D> = {},
): PlanEditorState<D> {
  const [state, dispatch] = useReducer(editorReducer<D>, initial, initialState<D>);
  const [view, setViewState] = useState<EditorView>('program');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SessionDraftTarget | null>(null);
  const [pickedDay, setPickedDay] = useState<SelectedDay | null>(null);
  const [shownDay, setShownDay] = useState<SelectedDay>(() => firstShownDay(initial));
  const [pendingEdit, setPendingEdit] = useState<PlanEditorState<D>['pendingEdit']>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  // The unnamed session and the document before its drop, to go back to when it is left without a name.
  const [naming, setNaming] = useState<{ sessionId: string; before: D } | null>(null);
  const dirty = useMemo(() => docSignature(state.doc) !== state.baselineSignature, [state.doc, state.baselineSignature]);

  // Library drops resolve after a fetch: the latest document is read here, not from the render that started the drop.
  const docRef = useRef(state.doc);
  const historyRef = useRef(state);
  const refusedRef = useRef(onRefused);
  const guardRef = useRef({ guard, onBlocked, lock, frozen });
  useEffect(() => {
    docRef.current = state.doc;
    historyRef.current = state;
    refusedRef.current = onRefused;
    guardRef.current = { guard, onBlocked, lock, frozen };
  });

  /** Why the week guard or a lock refuses going from `before` to `after`. */
  const refusal = useCallback((before: D, after: D): string | undefined => {
    const { guard: weeks, lock: rules } = guardRef.current;
    return weeks?.(before, after) || rules?.check(before, after);
  }, []);
  /** Says why, and returns true, when there is a reason to refuse. */
  const report = useCallback((reason: string | undefined): boolean => {
    if (reason) {
      guardRef.current.onBlocked?.(reason);
    }
    return Boolean(reason);
  }, []);

  const edit = useCallback<PlanEditorState<D>['edit']>(
    (update, coalesceKey) => {
      const { lock: rules, frozen: onFrozen } = guardRef.current;
      if (onFrozen) {
        if (update(docRef.current) !== docRef.current) {
          onFrozen();
        }
        return false;
      }
      if (!rules) {
        dispatch({ type: 'edit', update, coalesceKey: coalesceKey ?? null });
        return true;
      }
      const next = update(docRef.current);
      if (next === docRef.current) {
        return true;
      }
      if (report(rules.check(docRef.current, next))) {
        return false;
      }
      docRef.current = next;
      dispatch({ type: 'edit', update: () => next, coalesceKey: coalesceKey ?? null });
      return true;
    },
    [report],
  );
  // Undo and redo pin what is locked, so a lock only refuses them when that is impossible.
  const travel = useCallback(
    (type: 'undo' | 'redo') => {
      const target = type === 'undo' ? historyRef.current.past.at(-1) : historyRef.current.future[0];
      const { guard: weeks, lock: rules } = guardRef.current;
      if (target && report(weeks?.(docRef.current, target) || rules?.history(docRef.current, target))) {
        return;
      }
      // A week can change its number or vanish under an undo, redo or week operation, so those clear the pick.
      setPickedDay(null);
      dispatch({ type, pin: rules?.pin });
    },
    [report],
  );
  const undo = useCallback(() => travel('undo'), [travel]);
  const redo = useCallback(() => travel('redo'), [travel]);
  const markSaved = useCallback<PlanEditorState<D>['markSaved']>((saved, sent) => dispatch({ type: 'saved', baseline: saved, sent }), []);

  const apply = useCallback((run: (doc: D) => OpResult<D>, coalesceKey: string | null = null): boolean => {
    const result = run(docRef.current);
    if (!result.ok) {
      refusedRef.current?.(result.reason);
      return false;
    }
    if (result.doc === docRef.current || report(refusal(docRef.current, result.doc))) {
      return false;
    }
    if (guardRef.current.frozen) {
      guardRef.current.frozen();
      return false;
    }
    docRef.current = result.doc;
    dispatch({ type: 'edit', update: () => result.doc, coalesceKey });
    return true;
  }, [refusal, report]);

  const blockedReason = useCallback<PlanEditorState<D>['blockedReason']>((change) => {
    // Without a guard nothing is refused, so the change is not even worked out.
    if (!guardRef.current.guard && !guardRef.current.lock) {
      return undefined;
    }
    const result = change(docRef.current);
    return result.ok ? refusal(docRef.current, result.doc) : undefined;
  }, [refusal]);

  /**
   * Leaves the unnamed session: one still without a name goes away, with everything done to it since the drop.
   * Returns how to correct a slot worked out before that, since a removal moves the sessions below it up.
   */
  const finishNaming = useCallback((): SlotFix => {
    if (!naming) {
      return KEEP_SLOT;
    }
    setNaming(null);
    const found = locateSession(docRef.current, naming.sessionId);
    if (found && (found.session.name ?? '').trim() === '') {
      const removedAt = daySessionIds(docRef.current, found.weekNumber, found.dayOfWeek).indexOf(naming.sessionId);
      const action = { type: 'rollback' as const, to: naming.before, fallback: (doc: D) => removeSessionOp(doc, naming.sessionId), pin: guardRef.current.lock?.pin };
      // A change made in the same event must start from the rolled-back document, not from the one on screen.
      historyRef.current = editorReducer(historyRef.current, action);
      docRef.current = historyRef.current.doc;
      dispatch(action);
      return (weekNumber, dayOfWeek, at) =>
        at !== undefined && at > removedAt && weekNumber === found.weekNumber && dayOfWeek === found.dayOfWeek ? at - 1 : at;
    }
    return KEEP_SLOT;
  }, [naming]);

  const addSession = useCallback<PlanEditorState<D>['addSession']>(
    (weekNumber, dayOfWeek, session, at) => {
      const slot = finishNaming()(weekNumber, dayOfWeek, at);
      return apply((doc) => addSessionOp(doc, weekNumber, dayOfWeek, session, slot));
    },
    [apply, finishNaming],
  );
  const moveSession = useCallback<PlanEditorState<D>['moveSession']>(
    (sessionId, weekNumber, dayOfWeek, at) => apply((doc) => moveSessionOp(doc, sessionId, weekNumber, dayOfWeek, at)),
    [apply],
  );
  const copySession = useCallback<PlanEditorState<D>['copySession']>(
    (sessionId, weekNumber, dayOfWeek, at) => {
      const slot = sessionId === naming?.sessionId ? at : finishNaming()(weekNumber, dayOfWeek, at);
      return apply((doc) => copySessionOp(doc, sessionId, weekNumber, dayOfWeek, slot, planFields));
    },
    [apply, planFields, naming, finishNaming],
  );
  const addWorkoutToSession = useCallback<PlanEditorState<D>['addWorkoutToSession']>(
    (sessionId, workout) => apply((doc) => addWorkoutOp(doc, sessionId, workout)),
    [apply],
  );
  const addWeek = useCallback(() => apply(addWeekOp), [apply]);
  const copyLastWeek = useCallback<PlanEditorState<D>['copyLastWeek']>((progression) => apply((doc) => copyLastWeekOp(doc, progression, planFields)), [apply, planFields]);
  const insertWeek = useCallback<PlanEditorState<D>['insertWeek']>(
    (at) => {
      setPickedDay(null);
      return apply((doc) => insertWeekOp(doc, at));
    },
    [apply],
  );
  const duplicateWeek = useCallback<PlanEditorState<D>['duplicateWeek']>((weekNumber) => apply((doc) => duplicateWeekOp(doc, weekNumber, planFields)), [apply, planFields]);
  const clearWeek = useCallback<PlanEditorState<D>['clearWeek']>((weekNumber) => apply((doc) => clearWeekOp(doc, weekNumber, guardRef.current.lock?.skips)), [apply]);
  const deleteWeek = useCallback<PlanEditorState<D>['deleteWeek']>(
    (weekNumber) => {
      setPickedDay(null);
      return apply((doc) => deleteWeekOp(doc, weekNumber));
    },
    [apply],
  );
  const moveWeek = useCallback<PlanEditorState<D>['moveWeek']>(
    (from, to) => {
      setPickedDay(null);
      return apply((doc) => moveWeekOp(doc, from, to));
    },
    [apply],
  );
  const moveDay = useCallback<PlanEditorState<D>['moveDay']>((from, to) => apply((doc) => moveDayOp(doc, from, to, guardRef.current.lock?.skips)), [apply]);
  const copyDay = useCallback<PlanEditorState<D>['copyDay']>(
    (from, to, mode) => {
      const result = copyDayOp(docRef.current, from, to, mode, planFields, guardRef.current.lock?.skips);
      apply(() => ({ ok: true, doc: result.doc }));
      return { full: result.skipped, locked: result.locked ?? [] };
    },
    [apply, planFields],
  );
  const copyWeek = useCallback<PlanEditorState<D>['copyWeek']>(
    (from, to, mode) => apply((doc) => copyWeekOp(doc, from, to, mode, planFields, guardRef.current.lock?.skips)),
    [apply, planFields],
  );
  const getDoc = useCallback(() => docRef.current, []);
  const isDirty = useCallback(() => docSignature(docRef.current) !== historyRef.current.baselineSignature, []);
  const replace = useCallback((next: D) => {
    docRef.current = next;
    dispatch({ type: 'edit', update: () => next, coalesceKey: null });
  }, []);
  const toggleDay = useCallback((weekNumber: number, dayOfWeek: number) => {
    setPickedDay((current) => (current?.weekNumber === weekNumber && current.dayOfWeek === dayOfWeek ? null : { weekNumber, dayOfWeek }));
  }, []);
  // The pick is dropped when its week is gone, whatever removed it.
  const selectedDay = pickedDay && state.doc.weeks.some((week) => week.weekNumber === pickedDay.weekNumber) ? pickedDay : null;

  // The shown week can vanish under an undo or a week operation: fall back to the first week.
  const dayPosition: SelectedDay = state.doc.weeks.some((week) => week.weekNumber === shownDay.weekNumber)
    ? shownDay
    : { weekNumber: state.doc.weeks[0]?.weekNumber ?? 1, dayOfWeek: shownDay.dayOfWeek };

  const addUnnamedSession = useCallback<PlanEditorState<D>['addUnnamedSession']>(
    (weekNumber, dayOfWeek, session, at) => {
      const slot = finishNaming()(weekNumber, dayOfWeek, at);
      const before = docRef.current;
      const sessionId = session.sessionId ?? '';
      // Shares its key with the name typing below, so one Undo takes back the drop and its name together.
      const placed = apply((doc) => addSessionOp(doc, weekNumber, dayOfWeek, { ...session, name: '' }, slot), `session-name:${sessionId}`);
      if (placed) {
        setNaming({ sessionId, before });
        if (view === 'program') {
          setSelectedSessionId(sessionId);
        } else {
          setActiveSessionId(sessionId);
        }
      }
      return placed;
    },
    [apply, finishNaming, view],
  );
  const renameSession = useCallback<PlanEditorState<D>['renameSession']>(
    (sessionId, name) => {
      const found = locateSession(docRef.current, sessionId);
      if (!found) {
        return;
      }
      edit((doc) => replaceSession(doc, sessionId, { ...found.session, name }), `session-name:${sessionId}`);
    },
    [edit],
  );

  const setView = useCallback(
    (next: EditorView) => {
      finishNaming();
      setViewState(next);
      setSelectedSessionId(null);
      setDraft(null);
      setActiveSessionId(null);
      if (next === 'day' && pickedDay) {
        setShownDay(pickedDay);
      }
    },
    [pickedDay, finishNaming],
  );
  const goToDay = useCallback((weekNumber: number, dayOfWeek: number) => {
    finishNaming();
    setShownDay({ weekNumber, dayOfWeek });
    setDraft(null);
    setActiveSessionId(null);
  }, [finishNaming]);
  const openSession = useCallback(
    (sessionId: string) => {
      if (naming && naming.sessionId !== sessionId) {
        finishNaming();
      }
      setSelectedSessionId((current) => (current === sessionId ? null : sessionId));
    },
    [naming, finishNaming],
  );
  const closeSession = useCallback(() => {
    finishNaming();
    setSelectedSessionId(null);
  }, [finishNaming]);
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
    finishNaming();
    setShownDay({ weekNumber, dayOfWeek });
    setDraft({ weekNumber, dayOfWeek, sessionId: newDraftSessionId() });
    setSelectedSessionId(null);
    setActiveSessionId(null);
    setViewState('day');
  }, [finishNaming]);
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
  const reorderSession = useCallback<PlanEditorState<D>['reorderSession']>(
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
    namingSessionId: naming?.sessionId ?? null,
    addUnnamedSession,
    renameSession,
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
    getDoc,
    isDirty,
    replace,
    blockedReason,
    selectedDay,
    toggleDay,
  };
}
