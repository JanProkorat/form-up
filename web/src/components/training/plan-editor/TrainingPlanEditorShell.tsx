import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Accessibility, Feedback, KeyboardSensor, PointerSensor } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { dragAnnouncements } from '@/components/training/templates/editor/dragAnnouncements';
import { refusedPlaces } from '@/components/training/plan-editor/refusedFields';
import { BookOpen } from 'lucide-react';
import type { MuscleGroup } from '@/api/generated';
import { PopoverBoundaryContext } from '@/components/plan-editor/PopoverBoundary';
import { useGridFlip, type FlipMove } from '@/components/plan-editor/useGridFlip';
import EditorSidePanel, { type EditorSideTabDef } from '@/components/editor/EditorSidePanel';
import { dragActivationConstraints } from '@/components/forms/builder/form-builder-drag';
import { BLOCKS_LIST_ID, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import { errorCodes } from '@/components/training/sessions/editor/sessionEditorErrors';
import TemplateCopyDropDialog, { type CopyChoice, type CopyDropRequest } from '@/components/training/templates/editor/TemplateCopyDropDialog';
import TemplateEditorHeader from '@/components/training/templates/editor/TemplateEditorHeader';
import TemplateLibraryPanel, { type LibraryExtraTab, type TemplateLibraryTab } from '@/components/training/templates/editor/TemplateLibraryPanel';
import TemplateProgramGrid from '@/components/training/templates/editor/TemplateProgramGrid';
import TemplateWeekMenu from '@/components/training/templates/editor/TemplateWeekMenu';
import { useWeekRowMotion } from '@/components/training/templates/editor/useWeekRowMotion';
import TemplateDayView from '@/components/training/templates/editor/TemplateDayView';
import TemplateSessionPopover from '@/components/training/templates/editor/TemplateSessionPopover';
import {
  insertionIndex,
  isPlacementPlan,
  measureAxisDrag,
  planAxisDrop,
  planDrop,
  readAxisDrag,
  readChipDrag,
  readChipRects,
  readDropTarget,
  type AxisMeasure,
  type DropHint,
  type DropPlan,
} from '@/components/training/templates/editor/template-editor-drag';
import { SESSION_POPOVER_DROP_ID, releasedOverPopover, type SessionActionsRegistry } from '@/components/training/templates/editor/template-session-drag';
import {
  MAX_SESSIONS_PER_WEEK,
  copyDay as copyDayPreview,
  dayEmptyFlipKey,
  dayHasSessions,
  dayNoteFlipKey,
  movedPosition,
  weekNoteFlipKey,
  weekAppendExceedsCap,
  clearableSessionCount,
  weeksLockedForMove,
  locateSession,
  type CopyMode,
  sessionFromLibrary,
  sessionFromWorkout,
  setDayNote,
  setDayNoteInAllWeeks,
  setWeekNote,
  validateDoc,
  weekSessionCount,
  workoutFromLibrary,
  deleteWeek,
  copyLastWeek,
  duplicateWeek,
  insertWeek,
  moveWeek,
  type CapReason,
  type OpResult,
  type WeeksDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import { sessionFromExercise } from '@/components/training/templates/editor/templateSessionAdapter';
import { usePlanEditorState, type EditorView, type LockRules, type PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import { usePlanBodyParts } from '@/components/training/plan-editor/usePlanBodyParts';
import {
  PlanEditorHostContext,
  TEMPLATE_EDITOR_TEXTS,
  isSessionLocked,
  refusedKey,
  type PlanDecorations,
  type PlanEditorTexts,
  type PlanLocks,
} from '@/components/training/plan-editor/planEditorHost';
import type { PlanFields } from '@/components/training/sessions/editor/sessionEditorModel';
import { readLibraryDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import { WorkoutLeaveDialog } from '@/components/training/workouts/editor/WorkoutEditorHeader';
import { Button } from '@/components/ui/button';
import { sidePanelStartsOpen } from '@/hooks/useSidePanelStartsOpen';
import { useLibrarySessionLoader, useLibraryWorkoutDetailLoader } from '@/hooks/useTrainingTemplatesQueries';
import { useUnsavedChangesBlocker } from '@/hooks/useUnsavedChangesBlocker';
import { getApiErrorMessage, showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

const NO_SESSIONS: ReadonlySet<string> = new Set();
const DRAG_SENSORS = [PointerSensor.configure({ activationConstraints: dragActivationConstraints }), KeyboardSensor];
/** How long a weekday or week drag rests over a column or week before its copy outline shows. */
const ONTO_HINT_DELAY_MS = 120;

/** What a host's slots see of the editor. */
export interface PlanEditorContext<D extends WeeksDoc> {
  doc: D;
  edit: PlanEditorState<D>['edit'];
  readOnly: boolean;
  dirty: boolean;
  view: EditorView;
  /** The week of the Day view or of the open session popover, else null. */
  weekNumber: number | null;
  /** Main muscles per exercise external id, unsaved exercises included. */
  bodyParts: Record<string, MuscleGroup[]>;
  /** Opens the side panel on a Library sub-tab. */
  browse: (tab: TemplateLibraryTab) => void;
  /** Saves unsaved edits; false when that failed, so nothing that depends on them may run. */
  flush: () => Promise<boolean>;
  leaveWithoutPrompt: (navigate: () => void) => void;
  /** Shows the version-conflict banner for an action that lost to a newer version. */
  reportConflict: () => void;
}

interface Props<D extends WeeksDoc> {
  /** Read once: remount the editor to show another document. */
  initialDoc: D;
  /** Browsing only. */
  readOnly: boolean;
  planFields?: PlanFields;
  texts?: PlanEditorTexts;
  locks?: PlanLocks;
  /** Set for a plan with locks: what edits, undo and week actions must leave alone. */
  lockRules?: LockRules<D>;
  /** What to mark on the plan, read from the document being edited. */
  decorate?: (doc: D, replace: (next: D) => void) => PlanDecorations;
  /** Why a change to the weeks is not allowed, already translated, or undefined. */
  weekGuard?: (before: D, after: D) => string | undefined;
  /** Extra line of a week, from the document being edited. */
  renderWeekMeta?: (weekNumber: number, doc: D) => ReactNode;
  backTo: string;
  /** Saves the document and resolves to the server's copy; rejects with the API error. */
  onSave: (doc: D) => Promise<D>;
  saving: boolean;
  /** The error code of a save that lost to a newer version. */
  versionConflictCode: string;
  /** Toast of a version conflict, besides the banner. */
  conflictToast?: string;
  /** True when the host has dealt with a failed save itself, so no toast is shown. */
  handleSaveError?: (error: unknown) => boolean;
  /** The side panel tab open at first. */
  initialSideTab?: string;
  /** Refetches the server copy and remounts the editor on it, dropping the local edits. */
  onReload: () => void;
  /** Main muscles per exercise external id as of the last load or save; the shell looks up exercises added since. */
  bodyParts?: Record<string, MuscleGroup[]>;
  headerLeading?: ReactNode;
  headerActions?: (context: PlanEditorContext<D>) => ReactNode;
  /** The side panel's tabs; `library` is null when read-only. Without it the Library is the only tab. */
  sideTabs?: (context: PlanEditorContext<D>, library: EditorSideTabDef<string> | null) => EditorSideTabDef<string>[];
  libraryExtraTabs?: (context: PlanEditorContext<D>) => LibraryExtraTab[];
  aboveGrid?: (context: PlanEditorContext<D>) => ReactNode;
  belowGrid?: (context: PlanEditorContext<D>) => ReactNode;
  /** When set nothing can be changed or saved, and trying calls this. */
  frozen?: () => void;
  /** Save as the outline button, where another action is the main one. */
  secondarySave?: boolean;
  /** Replaces the read-only note. */
  readOnlyNotice?: ReactNode;
  /** Shown in the header where the save status is, for a read-only document. */
  readOnlyStatus?: ReactNode;
  renderWeekAction?: (weekNumber: number, context: PlanEditorContext<D>) => ReactNode;
  /** Set for a client plan: weeks copy onto another from their menu, and a draft week is removed and saved at once. */
  weekTools?: { isDraft: (weekNumber: number) => boolean; clientFirstName: string };
}

const NO_LOCKS: PlanLocks = {};

interface CollisionSource {
  collisionObserver: { computeCollisions: () => readonly { id: unknown }[] };
}

/**
 * The drop target under the pointer right now. `operation.target` waits for React to render each target change, so on
 * a slow page it still names a day the drag has already left.
 */
function targetUnderPointer(manager: CollisionSource): unknown {
  return manager.collisionObserver.computeCollisions()[0]?.id;
}

/**
 * The week-grid plan editor shared by the training template and client plan pages. The host owns loading, saving and
 * server facts; the document is local until it is saved.
 */
export default function TrainingPlanEditorShell<D extends WeeksDoc>({
  initialDoc,
  readOnly,
  planFields = 'keep',
  texts = TEMPLATE_EDITOR_TEXTS,
  locks = NO_LOCKS,
  lockRules,
  decorate,
  weekGuard,
  renderWeekMeta,
  backTo,
  onSave,
  saving,
  versionConflictCode,
  conflictToast,
  onReload,
  handleSaveError,
  initialSideTab = 'library',
  bodyParts: savedBodyParts,
  headerLeading,
  headerActions,
  sideTabs: hostSideTabs,
  libraryExtraTabs,
  aboveGrid,
  belowGrid,
  frozen,
  secondarySave,
  readOnlyNotice,
  readOnlyStatus,
  renderWeekAction,
  weekTools,
}: Props<D>) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [conflict, setConflict] = useState(false);
  const [refusedSessions, setRefusedSessions] = useState(NO_SESSIONS);
  const [panelOpen, setPanelOpen] = useState(sidePanelStartsOpen);
  const [sideTab, setSideTab] = useState(initialSideTab);
  const [libraryTab, setLibraryTab] = useState<TemplateLibraryTab>('sessions');
  const [addingId, setAddingId] = useState<string | null>(null);
  // The week whose note strip the week menu opened, so it shows (even empty) and takes focus.
  const [noteWeek, setNoteWeek] = useState<number | null>(null);
  // Where a placing drag would land on the Program grid; only while dragging.
  const [dropHint, setDropHint] = useState<DropHint | null>(null);
  // Where a weekday or week drag is, from the pointer: onto one (copy, it lights up) or in a gap (move, a line shows).
  const [axisHint, setAxisHint] = useState<AxisMeasure | null>(null);
  // The same, read at drop time: what the maintainer saw is what lands.
  const axisHintRef = useRef<AxisMeasure | null>(null);
  // The pointer listener of a running weekday or week drag.
  const axisTrackingRef = useRef<{ hasPointer: () => boolean; measureAt: () => AxisMeasure | null; stop: () => void } | null>(null);
  useEffect(() => () => axisTrackingRef.current?.stop(), []);
  // A weekday or week copied onto a filled one, waiting for Replace / Append.
  const [pendingCopy, setPendingCopy] = useState<{ axis: 'day' | 'week'; from: number; to: number } | null>(null);
  // Every mounted session (popover or Day view panel) registers its library actions here: library "+" and drops go to them.
  const sessionActions = useRef<SessionActionsRegistry>(new Map());
  // The scrolling content area: popovers stay inside it so they never cover the fixed header.
  const [scrollArea, setScrollArea] = useState<HTMLDivElement | null>(null);

  const state = usePlanEditorState(initialDoc, {
    planFields,
    guard: weekGuard,
    onRefused: (reason: CapReason) => useToastStore.getState().addToast(t(refusedKey(reason, texts)), 'error'),
    onBlocked: toastBlocked,
    lock: lockRules,
    frozen,
  });
  const { doc } = state;
  // Drag announcements are built once with the drag manager, so they read the latest document from here.
  const announcing = useRef({ doc, t });
  useEffect(() => {
    announcing.current = { doc, t };
  });
  const bodyParts = usePlanBodyParts(doc.weeks, savedBodyParts);
  const skips = lockRules?.skips;
  // The slide of the sessions when a weekday column or a week row moves; it plays in the commit that carries the new document.
  const flip = useGridFlip(scrollArea, doc, null);
  // Sessions keep their ids when a weekday or week moves, so each one slides from its old cell to its new one.
  // Notes and empty cells are keyed by their cell, so the caller says where each cell's content lands.
  const slideSessions = (cells: FlipMove[] = []) => {
    const cellKeys = new Set(cells.map((move) => move.from));
    // A dragged week also has a placeholder copy of each session on the page: one request per session is enough.
    const keys = new Set(Array.from(scrollArea?.querySelectorAll<HTMLElement>('[data-flip-key]') ?? [], (slot) => slot.dataset.flipKey ?? ''));
    const sessions = Array.from(keys, (key) => ({ from: key, to: key })).filter((move) => !cellKeys.has(move.from));
    flip([...sessions, ...cells]);
  };
  // Where every cell's note and "+" or rest mark (and, for a week move, the week note) land after a weekday or week moves.
  const cellMoves = (axis: 'day' | 'week', from: number, to: number, stays?: ReadonlySet<number>): FlipMove[] =>
    state.getDoc().weeks.flatMap((week) => {
      const weekNumber = week.weekNumber ?? 0;
      if (stays?.has(weekNumber)) {
        return [];
      }
      const targetWeek = axis === 'week' ? movedPosition(weekNumber, from, to) : weekNumber;
      const days = Array.from({ length: 7 }, (_, index) => {
        const dayOfWeek = index + 1;
        const targetDay = axis === 'day' ? movedPosition(dayOfWeek, from, to) : dayOfWeek;
        return [
          { from: dayNoteFlipKey(weekNumber, dayOfWeek), to: dayNoteFlipKey(targetWeek, targetDay) },
          { from: dayEmptyFlipKey(weekNumber, dayOfWeek), to: dayEmptyFlipKey(targetWeek, targetDay) },
        ];
      }).flat();
      return axis === 'week' ? [...days, { from: weekNoteFlipKey(weekNumber), to: weekNoteFlipKey(targetWeek) }] : days;
    });
  // Week rows grow open when a week is added and fold shut before one is deleted.
  const weekMotion = useWeekRowMotion(scrollArea, doc);
  const lastWeek = state.weeks.length + 1;
  const dirty = !readOnly && state.dirty;

  const loadSession = useLibrarySessionLoader();
  const loadWorkout = useLibraryWorkoutDetailLoader();
  const { blocker, leaveWithoutPrompt } = useUnsavedChangesBlocker(dirty);

  // Alt is read at drop time: a drag that starts plain and presses Alt before the drop still copies.
  const altRef = useRef(false);
  useEffect(() => {
    function track(event: KeyboardEvent | PointerEvent) {
      altRef.current = event.altKey;
    }
    window.addEventListener('keydown', track);
    window.addEventListener('keyup', track);
    window.addEventListener('pointermove', track);
    return () => {
      window.removeEventListener('keydown', track);
      window.removeEventListener('keyup', track);
      window.removeEventListener('pointermove', track);
    };
  }, []);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function toastBlocked(reason: string) {
    useToastStore.getState().addToast(reason, 'error');
  }

  /** Runs a week operation unless the guard refuses it, so a refused one never starts its animation. */
  function unlessBlocked(change: (current: D) => OpResult<D>, run: () => void) {
    // Asked before an animation starts, which a refused change would leave half done.
    if (frozen) {
      frozen();
      return;
    }
    const reason = state.blockedReason(change);
    if (reason) {
      toastBlocked(reason);
    } else {
      run();
    }
  }

  function sessionLocked(sessionId: string): boolean {
    const found = locateSession(state.getDoc(), sessionId);
    return Boolean(found && isSessionLocked(locks, sessionId, found.weekNumber, found.dayOfWeek));
  }

  /** A drop that would add to a locked day or session, or move one away. */
  function touchesLocked(plan: DropPlan): boolean {
    if (plan.kind === 'appendWorkout') {
      return sessionLocked(plan.sessionId);
    }
    if (plan.kind === 'moveSession' && sessionLocked(plan.sessionId)) {
      return true;
    }
    return 'dayOfWeek' in plan && Boolean(locks.day?.(plan.weekNumber, plan.dayOfWeek));
  }

  async function runPlan(plan: DropPlan) {
    if (touchesLocked(plan)) {
      return;
    }
    try {
      switch (plan.kind) {
        case 'moveSession':
          state.moveSession(plan.sessionId, plan.weekNumber, plan.dayOfWeek, plan.index);
          return;
        case 'copySession':
          state.copySession(plan.sessionId, plan.weekNumber, plan.dayOfWeek, plan.index);
          return;
        case 'addLibrarySession': {
          setAddingId(plan.templateId);
          const detail = await loadSession(plan.templateId);
          state.addSession(plan.weekNumber, plan.dayOfWeek, sessionFromLibrary(detail, planFields), plan.index);
          return;
        }
        case 'newSessionFromWorkout': {
          setAddingId(plan.workoutId);
          const workout = await loadWorkout(plan.workoutId);
          state.addUnnamedSession(plan.weekNumber, plan.dayOfWeek, sessionFromWorkout(workout, undefined, planFields), plan.index);
          return;
        }
        case 'newSessionFromExercise':
          state.addUnnamedSession(plan.weekNumber, plan.dayOfWeek, sessionFromExercise({ exerciseId: plan.exerciseId, name: plan.name }), plan.index);
          return;
        case 'appendWorkout': {
          setAddingId(plan.workoutId);
          const workout = await loadWorkout(plan.workoutId);
          state.addWorkoutToSession(plan.sessionId, workoutFromLibrary(workout, 1, planFields));
          return;
        }
        case 'reorderWeek':
          unlessBlocked(
            (current) => moveWeek(current, plan.fromWeekNumber, plan.toWeekNumber),
            () => {
              slideSessions(cellMoves('week', plan.fromWeekNumber, plan.toWeekNumber));
              state.moveWeek(plan.fromWeekNumber, plan.toWeekNumber);
            },
          );
          return;
        case 'moveDay':
          moveWeekday(plan.fromDay, plan.toDay);
          return;
        case 'copyDay':
          // An empty target weekday in every week needs no choice.
          if (!dayHasSessions(state.getDoc(), plan.toDay)) {
            copyWeekday(plan.fromDay, plan.toDay, 'copy');
            return;
          }
          setPendingCopy({ axis: 'day', from: plan.fromDay, to: plan.toDay });
          return;
        case 'copyWeek': {
          // Sunday past means the whole week is.
          if (skips?.day?.(plan.toWeekNumber, 7)) {
            toastBlocked(t('clientTrainingEditor.locks.pastWeek'));
            return;
          }
          const target = state.getDoc().weeks.find((week) => week.weekNumber === plan.toWeekNumber);
          if (target && weekSessionCount(target) > 0) {
            setPendingCopy({ axis: 'week', from: plan.fromWeekNumber, to: plan.toWeekNumber });
          } else {
            state.copyWeek(plan.fromWeekNumber, plan.toWeekNumber, 'replace');
          }
          return;
        }
        case 'none':
          return;
      }
    } catch (error) {
      showApiError(error, texts.addFailed);
    } finally {
      setAddingId(null);
    }
  }

  const weekName = (weekNumber: number) => t('trainingTemplates.editor.program.week', { number: weekNumber });
  const dayName = (dayOfWeek: number) => t(`trainingTemplates.editor.days.${dayOfWeek}`);

  function toastSkippedWeeks(weeks: number[]) {
    if (weeks.length > 0) {
      useToastStore
        .getState()
        .addToast(t('trainingTemplates.editor.copyDrop.skippedToast', { weeks: weeks.map(weekName).join(', '), max: MAX_SESSIONS_PER_WEEK }), 'error');
    }
  }

  /** Names the weeks left alone because of a lock; when that is all of them, says nothing changed. */
  function toastLockedWeeks(weeks: number[], all: boolean) {
    if (weeks.length > 0) {
      toastBlocked(t(all ? 'clientTrainingEditor.locks.allWeeksSkipped' : 'clientTrainingEditor.locks.weeksSkipped', { weeks: weeks.map(weekName).join(', ') }));
    }
  }

  function moveWeekday(fromDay: number, toDay: number) {
    const current = state.getDoc();
    const locked = weeksLockedForMove(current, fromDay, toDay, skips);
    const all = locked.length === current.weeks.length;
    if (!all) {
      // A week that stays takes no part in the slide.
      slideSessions(cellMoves('day', fromDay, toDay, new Set(locked)));
      state.moveDay(fromDay, toDay);
    }
    toastLockedWeeks(locked, all);
  }

  function copyWeekday(fromDay: number, toDay: number, mode: CopyMode) {
    const before = state.getDoc();
    const { full, locked } = state.copyDay(fromDay, toDay, mode);
    toastSkippedWeeks(full);
    toastLockedWeeks(locked, state.getDoc() === before && full.length === 0);
  }

  /** What the Replace / Append dialog shows for the pending copy, worked out up front from the current document. */
  function copyRequest(): CopyDropRequest | null {
    if (!pendingCopy) {
      return null;
    }
    const current = state.getDoc();
    if (pendingCopy.axis === 'day') {
      const skipped = (mode: 'replace' | 'append') =>
        copyDayPreview(current, pendingCopy.from, pendingCopy.to, mode, planFields, skips).skipped.map(weekName);
      return {
        axis: 'day',
        from: dayName(pendingCopy.from),
        to: dayName(pendingCopy.to),
        skippedAppend: skipped('append'),
        skippedReplace: skipped('replace'),
        appendBlocked: false,
      };
    }
    return {
      axis: 'week',
      from: weekName(pendingCopy.from),
      to: weekName(pendingCopy.to),
      skippedAppend: [],
      skippedReplace: [],
      appendBlocked: weekAppendExceedsCap(current, pendingCopy.from, pendingCopy.to, skips),
    };
  }

  function resolveCopy(choice: CopyChoice) {
    const pending = pendingCopy;
    setPendingCopy(null);
    if (!pending) {
      return;
    }
    if (pending.axis === 'day') {
      copyWeekday(pending.from, pending.to, choice);
    } else {
      state.copyWeek(pending.from, pending.to, choice);
    }
  }

  function showAxisHint(nextAxis: AxisMeasure | null) {
    axisHintRef.current = nextAxis;
    setAxisHint((current) =>
      current?.axis === nextAxis?.axis && current?.offset === nextAxis?.offset && JSON.stringify(current?.zone) === JSON.stringify(nextAxis?.zone) ? current : nextAxis,
    );
  }

  /**
   * Follows a weekday or week drag from the browser's own pointer events: @dnd-kit can skip its last move events,
   * which left the line or the drop one zone behind the pointer.
   */
  function startAxisTracking(sourceData: unknown, startEvent: Event | undefined) {
    // A keyboard drag has no pointer to follow: @dnd-kit's own move events place it.
    const axisDrag = readOnly || state.view !== 'program' || startEvent instanceof KeyboardEvent ? null : readAxisDrag(sourceData, weekNumbersOf());
    if (!axisDrag) {
      return;
    }
    let last: { x: number; y: number } | null = null;
    let ontoTimer: number | undefined;
    const sameZone = (a: AxisMeasure | null, b: AxisMeasure | null) => JSON.stringify(a?.zone) === JSON.stringify(b?.zone);
    const onPointerMove = (event: PointerEvent) => {
      last = { x: event.clientX, y: event.clientY };
      const measured = measureAxisDrag(axisDrag, last, weekNumbersOf());
      if (measured?.zone.kind !== 'onto') {
        window.clearTimeout(ontoTimer);
        ontoTimer = undefined;
        showAxisHint(measured);
        return;
      }
      // A pointer crossing a column or week only passes its middle: the copy outline waits until it rests there,
      // so a move across the grid does not flash every column it crosses.
      if (sameZone(measured, axisHintRef.current) || ontoTimer !== undefined) {
        return;
      }
      showAxisHint(null);
      ontoTimer = window.setTimeout(() => {
        ontoTimer = undefined;
        const settled = last ? measureAxisDrag(axisDrag, last, weekNumbersOf()) : null;
        showAxisHint(settled);
      }, ONTO_HINT_DELAY_MS);
    };
    window.addEventListener('pointermove', onPointerMove, true);
    axisTrackingRef.current = {
      hasPointer: () => last !== null,
      // A copy happens only onto the column or week the outline already shows; released before it shows, nothing happens.
      measureAt: () => {
        const measured = last ? measureAxisDrag(axisDrag, last, weekNumbersOf()) : null;
        return measured?.zone.kind === 'onto' && !sameZone(measured, axisHintRef.current) ? null : measured;
      },
      stop: () => {
        window.clearTimeout(ontoTimer);
        window.removeEventListener('pointermove', onPointerMove, true);
      },
    };
  }

  /** The week numbers in document order: the order of the week rows. */
  function weekNumbersOf(): number[] {
    return state.getDoc().weeks.map((week) => week.weekNumber ?? 0);
  }

  /** The drop outcome with its insertion index, measured from the chips of the target day against the pointer height. */
  function planAt(sourceData: unknown, targetId: unknown, alt: boolean, pointerY: number): DropPlan {
    const plan = planDrop(state.doc, sourceData, targetId, alt);
    if (!isPlacementPlan(plan)) {
      return plan;
    }
    const index = insertionIndex(pointerY, readChipRects(plan.weekNumber, plan.dayOfWeek), readChipDrag(sourceData)?.sessionId);
    return planDrop(state.doc, sourceData, targetId, alt, index);
  }

  /** Follows the pointer over the Program grid: the day and slot a placing drag would land on, or none. */
  function updateDropHint(operation: { source?: { data?: unknown } | null; position: { current: { x: number; y: number } } }, manager: CollisionSource) {
    let next: DropHint | null = null;
    let nextAxis: AxisMeasure | null = null;
    if (!readOnly && state.view === 'program') {
      const position = operation.position.current;
      const axisDrag = readAxisDrag(operation.source?.data, weekNumbersOf());
      if (axisDrag) {
        nextAxis = measureAxisDrag(axisDrag, position, weekNumbersOf());
      } else {
        const popoverId = targetSessionId();
        if (!(popoverId && releasedOverPopover(position))) {
          const plan = planAt(operation.source?.data, targetUnderPointer(manager), altRef.current, position.y);
          if (isPlacementPlan(plan)) {
            next = { weekNumber: plan.weekNumber, dayOfWeek: plan.dayOfWeek, index: plan.index ?? 0 };
          }
        }
      }
    }
    // An axis drag is followed only by its own pointer listener (startAxisTracking): @dnd-kit's position can lag it.
    if (!axisTrackingRef.current?.hasPointer()) {
      showAxisHint(nextAxis);
    }
    setDropHint((current) =>
      current?.weekNumber === next?.weekNumber && current?.dayOfWeek === next?.dayOfWeek && current?.index === next?.index ? current : next,
    );
  }

  /** The session library "+" feeds: the one in the open popover, or on the Day view the one touched last (or the new one being built). */
  function targetSessionId(): string | null {
    const found = (id: string | null) => (id && locateSession(state.getDoc(), id) && !sessionLocked(id) ? id : null);
    if (state.view === 'program') {
      return found(state.selectedSessionId);
    }
    if (state.draft) {
      return state.draft.sessionId;
    }
    const active = found(state.activeSessionId);
    const where = active ? locateSession(state.getDoc(), active) : undefined;
    return where && where.weekNumber === state.dayPosition.weekNumber && where.dayOfWeek === state.dayPosition.dayOfWeek ? active : null;
  }

  /** The day a library "+" starts a new session on: the shown day in the Day view, else the one picked in the grid. */
  function targetDay() {
    const day = state.view === 'day' ? state.dayPosition : state.selectedDay;
    return day && locks.day?.(day.weekNumber, day.dayOfWeek) ? null : day;
  }

  /** Library "+" on a session or workout: a block of the target session; else a new session on the target day. */
  function addToSelectedDay(kind: 'session' | 'workout', id: string) {
    const sessionId = targetSessionId();
    const actions = sessionId ? sessionActions.current.get(sessionId) : undefined;
    if (actions) {
      if (kind === 'workout') {
        actions.addWorkout(id);
        return;
      }
      if (actions.addLibrarySession(id)) {
        return;
      }
    }
    const target = targetDay();
    if (!target) {
      return;
    }
    const base = { weekNumber: target.weekNumber, dayOfWeek: target.dayOfWeek };
    void runPlan(kind === 'session' ? { kind: 'addLibrarySession', templateId: id, ...base } : { kind: 'newSessionFromWorkout', workoutId: id, ...base });
  }

  /** Library "+" on an exercise: a block of the target session; else a new session on the target day. */
  function addExerciseToDay(ref: { exerciseId: string; name: string }) {
    const sessionId = targetSessionId();
    const actions = sessionId ? sessionActions.current.get(sessionId) : undefined;
    if (actions) {
      actions.addExercise(ref);
      return;
    }
    const target = targetDay();
    if (target) {
      void runPlan({ kind: 'newSessionFromExercise', exerciseId: ref.exerciseId, name: ref.name, ...target });
    }
  }

  /** A finished drag in the Day view: a session reorders, a workout or exercise on a panel joins it, the rest follows the grid's rules. */
  function dropInDay(sourceData: unknown, targetId: unknown, alt: boolean) {
    const registry = sessionActions.current;
    const target = readDropTarget(targetId);
    if (target?.kind === 'chip') {
      const chip = readChipDrag(sourceData);
      if (chip) {
        state.reorderSession(chip.sessionId, target.sessionId);
        return;
      }
      if (readWorkoutDrag(sourceData) || readLibraryDrag(sourceData)) {
        registry.get(target.sessionId)?.drop(sourceData, BLOCKS_LIST_ID);
        return;
      }
    }
    if (target) {
      void runPlan(planDrop(state.doc, sourceData, targetId, alt));
      return;
    }
    if (state.draft) {
      registry.get(state.draft.sessionId)?.drop(sourceData, targetId);
      return;
    }
    if (targetId === BLOCKS_LIST_ID) {
      // Several lists share this id: the session touched last takes it.
      const id = targetSessionId();
      (id ? registry.get(id) : undefined)?.drop(sourceData, targetId);
      return;
    }
    // A block or row of one session: only its owner recognises the target.
    for (const actions of registry.values()) {
      actions.drop(sourceData, targetId);
    }
  }

  /** The host's wording for the two refusals that name what is edited. */
  function issueKey(messageKey: string): string {
    if (messageKey === TEMPLATE_EDITOR_TEXTS.nameRequired) return texts.nameRequired;
    if (messageKey === TEMPLATE_EDITOR_TEXTS.weeksRange) return texts.weeksRange;
    return messageKey;
  }

  /** A refused field is named by its place, and its session tile gets the red outline; nothing is reloaded. */
  function showSaveError(error: unknown, sent: D) {
    const places = refusedPlaces(error, sent);
    setRefusedSessions(new Set(places.map((place) => place.sessionId)));
    const [first] = places;
    if (!first) {
      showApiError(error, texts.saveFailed);
      return;
    }
    const message = t(`trainingTemplates.editor.errors.${first.exercise ? 'refusedAtExercise' : 'refusedAt'}`, {
      week: first.weekNumber,
      day: t(`trainingTemplates.editor.sessionView.dayLong.${first.dayOfWeek}`),
      name: first.name,
      exercise: first.exercise,
      message: getApiErrorMessage(first.problem, texts.saveFailed),
    });
    useToastStore.getState().addToast(message, 'error');
  }

  async function save(): Promise<boolean> {
    const sent = state.getDoc();
    const first = validateDoc(sent, planFields)[0];
    if (first) {
      const day = first.params?.day;
      const params = day === undefined ? first.params : { ...first.params, day: t(`trainingTemplates.editor.sessionView.dayLong.${day}`) };
      useToastStore.getState().addToast(t(issueKey(first.messageKey), params), 'error');
      return false;
    }
    try {
      state.markSaved(await onSave(sent), sent);
      setConflict(false);
      setRefusedSessions(NO_SESSIONS);
      return true;
    } catch (error) {
      if (errorCodes(error).includes(versionConflictCode)) {
        setConflict(true);
        if (conflictToast) {
          useToastStore.getState().addToast(t(conflictToast), 'error');
        }
        return false;
      }
      if (!handleSaveError?.(error)) {
        showSaveError(error, sent);
      }
      return false;
    }
  }

  const flush = async () => (state.isDirty() ? save() : true);

  const openSessionWeek = state.selectedSessionId ? locateSession(doc, state.selectedSessionId)?.weekNumber : undefined;
  const shownWeekNumber = state.view === 'day' ? state.dayPosition.weekNumber : (openSessionWeek ?? null);
  const popoverOpen = state.view === 'program' && openSessionWeek !== undefined;

  function browse(tab: TemplateLibraryTab) {
    setLibraryTab(tab);
    setSideTab('library');
    setPanelOpen(true);
  }

  const context: PlanEditorContext<D> = {
    doc,
    edit: state.edit,
    readOnly,
    dirty,
    view: state.view,
    weekNumber: shownWeekNumber,
    bodyParts,
    browse,
    flush,
    leaveWithoutPrompt,
    reportConflict: () => setConflict(true),
  };
  const host = {
    texts,
    planFields,
    locks,
    decor: decorate?.(doc, state.replace),
    refusedSessions,
    renderWeekMeta: renderWeekMeta && ((weekNumber: number) => renderWeekMeta(weekNumber, doc)),
    renderWeekAction: renderWeekAction && ((weekNumber: number) => renderWeekAction(weekNumber, context)),
  };
  const library: EditorSideTabDef<string> | null = readOnly
    ? null
    : {
        id: 'library',
        label: t('trainingTemplates.editor.panel.library'),
        icon: BookOpen,
        content: (
          <div data-template-library="" className="contents">
            <TemplateLibraryPanel
              tab={libraryTab}
              onTabChange={setLibraryTab}
              addingId={addingId}
              addDisabledHint={state.view === 'program' && !state.selectedDay && !popoverOpen ? t('trainingTemplates.editor.library.selectDayHint') : undefined}
              onAddSession={(id) => addToSelectedDay('session', id)}
              onAddWorkout={(id) => addToSelectedDay('workout', id)}
              onAddExercise={addExerciseToDay}
              extraTabs={libraryExtraTabs?.(context)}
            />
          </div>
        ),
      };
  const sideTabs = hostSideTabs ? hostSideTabs(context, library) : library ? [library] : [];

  return (
    <PopoverBoundaryContext.Provider value={scrollArea}>
      <PlanEditorHostContext.Provider value={host}>
      <DragDropProvider
        sensors={DRAG_SENSORS}
        plugins={(defaults) =>
          defaults.map((plugin) => {
            if (plugin === Feedback) return Feedback.configure({ dropAnimation: null });
            if (plugin === Accessibility) {
              return Accessibility.configure({
                announcements: dragAnnouncements(() => announcing.current),
                screenReaderInstructions: { draggable: t('trainingTemplates.editor.dragAnnounce.instructions') },
              });
            }
            return plugin;
          })
        }
        onDragStart={(event) => startAxisTracking(event.operation.source?.data, event.nativeEvent)}
        onDragMove={(event, manager) => updateDropHint(event.operation, manager)}
        onDragOver={(event, manager) => updateDropHint(event.operation, manager)}
        onDragEnd={(event, manager) => {
          const tracking = axisTrackingRef.current;
          axisTrackingRef.current = null;
          tracking?.stop();
          // Measured again where the pointer is released, so the drop never acts on a zone it has already left.
          const axis = tracking?.hasPointer() ? tracking.measureAt() : axisHintRef.current;
          axisHintRef.current = null;
          setDropHint(null);
          setAxisHint(null);
          if (event.canceled || readOnly) {
            return;
          }
          const { source, target } = event.operation;
          // A weekday or week drag copies onto an item or moves into a gap, as last shown under the pointer.
          if (readAxisDrag(source?.data, weekNumbersOf())) {
            void runPlan(planAxisDrop(source?.data, axis?.zone ?? null, weekNumbersOf()));
            return;
          }
          const native = event.nativeEvent;
          const alt = (native instanceof MouseEvent || native instanceof KeyboardEvent ? native.altKey : altRef.current) || altRef.current;
          if (state.view === 'day') {
            dropInDay(source?.data, target?.id, alt);
            return;
          }
          // The open popover takes workouts and exercises on its drop zone and reorders its own blocks.
          const popoverId = targetSessionId();
          // A block or row drag stays inside the popover, so only a library drag needs the target under the pointer.
          const dropId = readWorkoutDrag(source?.data) || readLibraryDrag(source?.data) ? targetUnderPointer(manager) : target?.id;
          if (popoverId && dropId !== undefined && readDropTarget(dropId) === null) {
            sessionActions.current.get(popoverId)?.drop(source?.data, dropId);
            return;
          }
          // A grid day hidden under the popover never takes a drop: workouts and exercises join the popover's session, the rest is ignored.
          if (popoverId && releasedOverPopover(event.operation.position.current)) {
            if (readWorkoutDrag(source?.data) || readLibraryDrag(source?.data)) {
              sessionActions.current.get(popoverId)?.drop(source?.data, SESSION_POPOVER_DROP_ID);
            }
            return;
          }
          void runPlan(planAt(source?.data, targetUnderPointer(manager), alt, event.operation.position.current.y));
        }}
      >
        <div className="flex h-full min-h-0">
          <EditorSidePanel
            tabs={sideTabs}
            tab={readOnly && sideTab === 'library' ? (sideTabs[0]?.id ?? sideTab) : sideTab}
            onTabChange={setSideTab}
            open={panelOpen}
            onOpenChange={setPanelOpen}
            labels={{
              tabs: t('trainingTemplates.editor.panel.tabs'),
              collapse: t('trainingTemplates.editor.panel.collapse'),
              expand: t('trainingTemplates.editor.panel.expand'),
              openTab: (name) => t('trainingTemplates.editor.panel.open', { name }),
            }}
          />

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TemplateEditorHeader
              name={doc.name}
              view={state.view}
              onViewChange={state.setView}
              readOnly={readOnly}
              dirty={dirty}
              saving={saving}
              saveDisabled={conflict}
              secondarySave={secondarySave}
              onSaveLocked={frozen}
              readOnlyStatus={readOnlyStatus}
              canUndo={state.canUndo}
              canRedo={state.canRedo}
              onBack={() => navigate(backTo)}
              leading={headerLeading}
              actions={headerActions?.(context)}
              onUndo={state.undo}
              onRedo={state.redo}
              onSave={() => void save()}
            />

            <div ref={setScrollArea} data-testid="template-editor-scroll" className="@container/program flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-6 py-4">
              {readOnly &&
                (readOnlyNotice ?? (
                  <p role="note" className="rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
                    {t(texts.readOnly)}
                  </p>
                ))}
              {conflict && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                  <span className="min-w-0 flex-1">{t(texts.conflict)}</span>
                  <Button type="button" variant="outline" size="sm" onClick={onReload}>
                    {t('trainingTemplates.editor.conflict.reload')}
                  </Button>
                </div>
              )}
              {state.view === 'program' && aboveGrid?.(context)}
              {state.view === 'program' ? (
                <TemplateProgramGrid
                  weeks={state.weeks}
                  trainingDays={doc.trainingDays}
                  readOnly={readOnly}
                  selectedSessionId={state.selectedSessionId}
                  selectedDay={readOnly ? null : state.selectedDay}
                  dropHint={dropHint}
                  columnHint={axisHint?.axis === 'day' && axisHint.zone.kind === 'onto' ? axisHint.zone.index + 1 : null}
                  weekHint={axisHint?.axis === 'week' && axisHint.zone.kind === 'onto' ? (weekNumbersOf()[axisHint.zone.index] ?? null) : null}
                  moveLine={axisHint && axisHint.zone.kind === 'gap' ? { axis: axisHint.axis, offset: axisHint.offset } : null}
                  onOpenSession={state.openSession}
                  onCloseSession={state.closeSession}
                  bodyParts={bodyParts}
                  notes={
                    readOnly
                      ? undefined
                      : {
                          onWeekNote: (weekNumber, note) => state.edit((current) => setWeekNote(current, weekNumber, note), `week-note:${weekNumber}`),
                          onDayNote: (weekNumber, dayOfWeek, note) =>
                            state.edit((current) => setDayNote(current, weekNumber, dayOfWeek, note), `day-note:${weekNumber}:${dayOfWeek}`),
                          onWeekdayNote: (dayOfWeek, note) => void state.edit((current) => setDayNoteInAllWeeks(current, dayOfWeek, note, skips)),
                          editingWeek: noteWeek,
                          onWeekNoteDone: () => setNoteWeek(null),
                        }
                  }
                  renderSessionPopover={(session, weekNumber, dayOfWeek) =>
                    session.sessionId === state.selectedSessionId ? (
                      <TemplateSessionPopover
                        session={session}
                        weekNumber={weekNumber}
                        dayOfWeek={dayOfWeek}
                        state={state}
                        readOnly={readOnly}
                        registry={sessionActions.current}
                        onClose={state.closeSession}
                      />
                    ) : undefined
                  }
                  onAddSession={state.startCustomSession}
                  onSelectDay={state.toggleDay}
                  onAddWeek={() => weekMotion.reveal(lastWeek, state.addWeek)}
                  onCopyLastWeek={() => weekMotion.reveal(lastWeek, () => state.copyLastWeek(false))}
                  onCopyWeekWithProgression={() => weekMotion.reveal(lastWeek, () => state.copyLastWeek(true))}
                  copyLastBlocked={() => state.blockedReason((current) => copyLastWeek(current, false, planFields))}
                  renderWeekMenu={(week) =>
                    readOnly ? null : (
                      <TemplateWeekMenu
                        weekNumber={week.weekNumber ?? 0}
                        sessionCount={weekSessionCount(week)}
                        onlyWeek={state.weeks.length <= 1}
                        blockedReason={(item) => {
                          const number = week.weekNumber ?? 0;
                          return state.blockedReason((current) => {
                            if (item === 'duplicate') return duplicateWeek(current, number, planFields);
                            if (item === 'delete') return deleteWeek(current, number);
                            return insertWeek(current, item === 'insertAbove' ? number - 1 : number);
                          });
                        }}
                        onDuplicate={() => weekMotion.reveal((week.weekNumber ?? 0) + 1, () => state.duplicateWeek(week.weekNumber ?? 0))}
                        onInsertAbove={() => weekMotion.reveal(week.weekNumber ?? 1, () => state.insertWeek((week.weekNumber ?? 1) - 1))}
                        onInsertBelow={() => weekMotion.reveal((week.weekNumber ?? 0) + 1, () => state.insertWeek(week.weekNumber ?? 0))}
                        onClear={() => void state.clearWeek(week.weekNumber ?? 0)}
                        clearDisabledReason={
                          skips && clearableSessionCount(week, skips) === 0 && (weekSessionCount(week) > 0 || skips.day?.(week.weekNumber ?? 0, 1))
                            ? t('clientTrainingEditor.locks.nothingToClear')
                            : undefined
                        }
                        hasNote={Boolean(week.note)}
                        onNote={() => setNoteWeek(week.weekNumber ?? 0)}
                        copyTargets={
                          weekTools &&
                          state.weeks
                            .map((target) => target.weekNumber ?? 0)
                            // Sunday past means the whole week is.
                            .filter((target) => target !== week.weekNumber && !skips?.day?.(target, 7))
                        }
                        onCopyTo={(target) => void runPlan({ kind: 'copyWeek', fromWeekNumber: week.weekNumber ?? 0, toWeekNumber: target })}
                        removal={weekTools?.isDraft(week.weekNumber ?? 0) ? weekTools : undefined}
                        onDelete={() =>
                          unlessBlocked(
                            (current) => deleteWeek(current, week.weekNumber ?? 0),
                            () =>
                              weekMotion.fold(week.weekNumber ?? 0, () => {
                                const draft = weekTools?.isDraft(week.weekNumber ?? 0);
                                const removed = state.deleteWeek(week.weekNumber ?? 0);
                                if (removed && draft) {
                                  void flush();
                                }
                                return removed;
                              }),
                          )
                        }
                      />
                    )
                  }
                />
              ) : (
                <TemplateDayView state={state} readOnly={readOnly} registry={sessionActions.current} onBrowse={browse} />
              )}
              {state.view === 'program' && belowGrid?.(context)}
            </div>
          </div>
        </div>

        <TemplateCopyDropDialog drop={copyRequest()} onChoose={resolveCopy} onCancel={() => setPendingCopy(null)} />
        <WorkoutLeaveDialog blocker={blocker} body={t(texts.leaveBody)} />
      </DragDropProvider>
      </PlanEditorHostContext.Provider>
    </PopoverBoundaryContext.Provider>
  );
}
