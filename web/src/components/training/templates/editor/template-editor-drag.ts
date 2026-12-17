import { WORKOUT_DRAG, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import { LIBRARY_DRAG, readLibraryDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import { DAYS_IN_WEEK, locateSession, type TemplateDoc } from '@/components/training/templates/editor/templateEditorModel';

/** `type` of a library session's drag. */
export const LIBRARY_SESSION_DRAG = 'library-session';
/** `type` of a session chip's drag (move, or copy with Alt). */
export const CHIP_DRAG = 'template-session-chip';
/** `type` of a week row's drag (copy onto a week, move between weeks). */
export const WEEK_DRAG = 'template-week';
/** `type` of a library template's drag (copy its weeks from a week on). */
export const LIBRARY_TEMPLATE_DRAG = 'library-template';
/** `type` of a weekday header's drag (copy onto a weekday, move between weekdays, in every week). */
export const DAY_COLUMN_DRAG = 'template-day-column';
/** Drag types a week row takes: a library template. Week and weekday drags are placed from the pointer, see {@link axisDropZone}. */
export const WEEK_ACCEPTS = [LIBRARY_TEMPLATE_DRAG];
/** Drag types a day cell takes. A library exercise starts a new session on the day. */
export const DAY_ACCEPTS = [LIBRARY_SESSION_DRAG, WORKOUT_DRAG, CHIP_DRAG, LIBRARY_DRAG];
/** Drag types a session chip takes: a workout joins it as its next block, another chip lands on its day. */
export const CHIP_ACCEPTS = [WORKOUT_DRAG, CHIP_DRAG, LIBRARY_SESSION_DRAG];

export interface LibrarySessionDragData {
  kind: 'library-session';
  templateId: string;
  name: string;
}

export interface ChipDragData {
  kind: 'chip';
  sessionId: string;
}

export interface LibraryTemplateDragData {
  kind: 'library-template';
  templateId: string;
  name: string;
}

export interface WeekDragData {
  kind: 'week';
  weekNumber: number;
}

export interface DayColumnDragData {
  kind: 'day-column';
  dayOfWeek: number;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}

export function readLibrarySessionDrag(data: unknown): LibrarySessionDragData | null {
  const record = asRecord(data);
  return record?.kind === 'library-session' && typeof record.templateId === 'string' && typeof record.name === 'string'
    ? { kind: 'library-session', templateId: record.templateId, name: record.name }
    : null;
}

export function readLibraryTemplateDrag(data: unknown): LibraryTemplateDragData | null {
  const record = asRecord(data);
  return record?.kind === 'library-template' && typeof record.templateId === 'string' && typeof record.name === 'string'
    ? { kind: 'library-template', templateId: record.templateId, name: record.name }
    : null;
}

export function readWeekDrag(data: unknown): WeekDragData | null {
  const record = asRecord(data);
  return record?.kind === 'week' && typeof record.weekNumber === 'number' ? { kind: 'week', weekNumber: record.weekNumber } : null;
}

export function readDayColumnDrag(data: unknown): DayColumnDragData | null {
  const record = asRecord(data);
  return record?.kind === 'day-column' && typeof record.dayOfWeek === 'number' ? { kind: 'day-column', dayOfWeek: record.dayOfWeek } : null;
}

export function readChipDrag(data: unknown): ChipDragData | null {
  const record = asRecord(data);
  return record?.kind === 'chip' && typeof record.sessionId === 'string' ? { kind: 'chip', sessionId: record.sessionId } : null;
}

const DAY_PREFIX = 'template-day:';
const CHIP_PREFIX = 'template-chip:';
const WEEK_PREFIX = 'template-week:';

export function dayDropId(weekNumber: number, dayOfWeek: number): string {
  return `${DAY_PREFIX}${weekNumber}:${dayOfWeek}`;
}

export function weekDropId(weekNumber: number): string {
  return `${WEEK_PREFIX}${weekNumber}`;
}

export function chipDropId(sessionId: string): string {
  return `${CHIP_PREFIX}${sessionId}`;
}

export type DropTarget =
  | { kind: 'day'; weekNumber: number; dayOfWeek: number }
  | { kind: 'chip'; sessionId: string }
  | { kind: 'week'; weekNumber: number };

/** Reads a droppable id back into the day, chip or week it names. */
export function readDropTarget(id: unknown): DropTarget | null {
  if (typeof id !== 'string') {
    return null;
  }
  if (id.startsWith(DAY_PREFIX)) {
    const [week, day] = id.slice(DAY_PREFIX.length).split(':').map(Number);
    return week !== undefined && day !== undefined && Number.isFinite(week) && Number.isFinite(day)
      ? { kind: 'day', weekNumber: week, dayOfWeek: day }
      : null;
  }
  if (id.startsWith(WEEK_PREFIX)) {
    const week = Number(id.slice(WEEK_PREFIX.length));
    return Number.isFinite(week) ? { kind: 'week', weekNumber: week } : null;
  }
  return id.startsWith(CHIP_PREFIX) ? { kind: 'chip', sessionId: id.slice(CHIP_PREFIX.length) } : null;
}

/** What a finished drag asks the editor to do. Library sources are fetched in full before they are placed. */
export type DropPlan =
  | { kind: 'addLibrarySession'; templateId: string; weekNumber: number; dayOfWeek: number; index?: number }
  | { kind: 'newSessionFromWorkout'; workoutId: string; weekNumber: number; dayOfWeek: number; index?: number }
  | { kind: 'newSessionFromExercise'; exerciseId: string; name: string; weekNumber: number; dayOfWeek: number; index?: number }
  | { kind: 'appendWorkout'; workoutId: string; sessionId: string }
  | { kind: 'applyTemplate'; templateId: string; weekNumber: number }
  | { kind: 'reorderWeek'; fromWeekNumber: number; toWeekNumber: number }
  | { kind: 'copyWeek'; fromWeekNumber: number; toWeekNumber: number }
  | { kind: 'moveDay' | 'copyDay'; fromDay: number; toDay: number }
  | { kind: 'moveSession' | 'copySession'; sessionId: string; weekNumber: number; dayOfWeek: number; index?: number }
  | { kind: 'none' };

const NONE: DropPlan = { kind: 'none' };

/** A plan that puts a session on a day at an insertion index. */
export type PlacementPlan = Extract<DropPlan, { weekNumber: number; dayOfWeek: number }>;

export function isPlacementPlan(plan: DropPlan): plan is PlacementPlan {
  return (
    plan.kind === 'addLibrarySession' ||
    plan.kind === 'newSessionFromWorkout' ||
    plan.kind === 'newSessionFromExercise' ||
    plan.kind === 'moveSession' ||
    plan.kind === 'copySession'
  );
}

/** Where a placing drag would land on the Program grid: the day and the insertion index. */
export interface DropHint {
  weekNumber: number;
  dayOfWeek: number;
  index: number;
}

/** The vertical extent of one chip slot of a day. */
export interface ChipRect {
  sessionId: string;
  top: number;
  bottom: number;
}

/**
 * The insertion index for a pointer height: how many chips have their vertical midpoint above it, so below every chip
 * (or on empty day space) it is the end. `rects` are in day order; `skipSessionId` leaves out the dragged chip.
 */
export function insertionIndex(pointerY: number, rects: readonly ChipRect[], skipSessionId?: string): number {
  return rects.filter((rect) => rect.sessionId !== skipSessionId && (rect.top + rect.bottom) / 2 < pointerY).length;
}

/** Value of a day cell's `data-day-cell` attribute, which {@link readChipRects} finds it by. */
export function dayCellKey(weekNumber: number, dayOfWeek: number): string {
  return `${weekNumber}:${dayOfWeek}`;
}

/** Measures the chip slots of a day cell, in day order. */
export function readChipRects(weekNumber: number, dayOfWeek: number): ChipRect[] {
  const day = document.querySelector(`[data-day-cell="${dayCellKey(weekNumber, dayOfWeek)}"]`);
  return Array.from(day?.querySelectorAll<HTMLElement>('[data-chip-slot]') ?? []).map((slot) => {
    const box = slot.getBoundingClientRect();
    return { sessionId: slot.dataset.sessionId ?? '', top: box.top, bottom: box.bottom };
  });
}

/**
 * Maps a drag source and a drop target to an outcome. A library session lands as a copy on the day; a workout dropped
 * on a day starts a new session (block A) and dropped on a chip joins it as the next block; a library exercise
 * dropped on a day starts a new session and has no drop on a chip or a week; a chip moves, or copies with Alt. Weekday
 * and week drags are `none` here.
 * `index` is where a placed session lands among the day's sessions, not counting a dragged chip; none means the end.
 */
export function planDrop(doc: TemplateDoc, sourceData: unknown, targetId: unknown, alt: boolean, index?: number): DropPlan {
  const target = readDropTarget(targetId);
  if (!target) {
    return NONE;
  }
  // Weekday and week drags are placed from the pointer, not from a target: see planAxisDrop.
  if (readDayColumnDrag(sourceData) || readWeekDrag(sourceData)) {
    return NONE;
  }
  const libraryTemplate = readLibraryTemplateDrag(sourceData);
  if (libraryTemplate) {
    // A day or chip under the pointer counts as its week.
    const weekNumber = target.kind === 'chip' ? locateSession(doc, target.sessionId)?.weekNumber : target.weekNumber;
    return weekNumber === undefined ? NONE : { kind: 'applyTemplate', templateId: libraryTemplate.templateId, weekNumber };
  }
  if (target.kind === 'week') {
    return NONE;
  }
  const librarySession = readLibrarySessionDrag(sourceData);
  const workout = readWorkoutDrag(sourceData);
  const chip = readChipDrag(sourceData);
  const exercise = readLibraryDrag(sourceData);
  if (exercise) {
    return target.kind === 'day'
      ? { kind: 'newSessionFromExercise', exerciseId: exercise.exerciseId, name: exercise.name, weekNumber: target.weekNumber, dayOfWeek: target.dayOfWeek, index }
      : NONE;
  }
  const place = target.kind === 'day' ? target : locateSession(doc, target.sessionId);
  if (!place) {
    return NONE;
  }
  if (librarySession) {
    return { kind: 'addLibrarySession', templateId: librarySession.templateId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek, index };
  }
  if (workout) {
    return target.kind === 'chip'
      ? { kind: 'appendWorkout', workoutId: workout.workoutId, sessionId: target.sessionId }
      : { kind: 'newSessionFromWorkout', workoutId: workout.workoutId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek, index };
  }
  if (chip) {
    return { kind: alt ? 'copySession' : 'moveSession', sessionId: chip.sessionId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek, index };
  }
  return NONE;
}

/** A weekday or week drag held over the grid: its zone, and for a gap where its line goes (px from the grid's left or top). */
export interface AxisMeasure {
  axis: 'day' | 'week';
  zone: AxisZone;
  offset: number;
}

function measureAxisItems(selector: string, keyOf: (element: HTMLElement) => number, order: readonly number[], vertical: boolean): AxisRect[] | null {
  const boxes = new Map<number, DOMRect>();
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const key = keyOf(element);
    // @dnd-kit moves the dragged element and leaves a placeholder clone in its place: that clone holds the slot.
    // UNVERIFIED: `data-dnd-placeholder` is @dnd-kit/dom internals (seen in node_modules/@dnd-kit/dom/index.js), not
    // documented API — https://next.dndkit.com/ — recheck on an @dnd-kit upgrade.
    if (!boxes.has(key) || element.hasAttribute('data-dnd-placeholder')) {
      boxes.set(key, element.getBoundingClientRect());
    }
  }
  const rects: AxisRect[] = [];
  for (const key of order) {
    const box = boxes.get(key);
    if (!box) {
      return null;
    }
    rects.push(vertical ? { start: box.top, end: box.bottom } : { start: box.left, end: box.right });
  }
  return rects;
}

/**
 * Measures where a weekday or week drag is: the headers (`data-day-header`) or week rows (`data-week-row`) against the
 * pointer, anywhere over the grid. Null outside the grid, or on the source or a no-op gap.
 */
export function measureAxisDrag(
  drag: { axis: 'day' | 'week'; sourceIndex: number },
  pointer: { x: number; y: number },
  weekNumbers: readonly number[],
): AxisMeasure | null {
  const grid = document.querySelector('[data-program-grid]');
  if (!grid) {
    return null;
  }
  const box = grid.getBoundingClientRect();
  if (pointer.x < box.left || pointer.x > box.right || pointer.y < box.top || pointer.y > box.bottom) {
    return null;
  }
  const vertical = drag.axis === 'week';
  const rects =
    drag.axis === 'day'
      ? measureAxisItems('[data-day-header]', (element) => Number(element.dataset.dayHeader), Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1), false)
      : measureAxisItems('[data-week-row]', (element) => Number(element.dataset.weekRow), weekNumbers, true);
  if (!rects) {
    return null;
  }
  const zone = axisDropZone(vertical ? pointer.y : pointer.x, rects, drag.sourceIndex);
  if (!zone) {
    return null;
  }
  let line = 0;
  if (zone.kind === 'gap') {
    const before = rects[zone.before - 1];
    const after = rects[zone.before];
    // At either end the line sits as far outside the item as it would sit between two: half the measured gap.
    const halfGap = rects.length > 1 ? (rects[1].start - rects[0].end) / 2 : 0;
    line = before && after ? (before.end + after.start) / 2 : before ? before.end + halfGap : (after?.start ?? 0) - halfGap;
  }
  return { axis: drag.axis, zone, offset: line - (vertical ? box.top : box.left) };
}

/** The extent of one column (x) or row (y) on screen. */
export interface AxisRect {
  start: number;
  end: number;
}

/** Where a weekday or week drag is: onto one item, or in the gap before one (`before` counts the items left of the line). */
export type AxisZone = { kind: 'onto'; index: number } | { kind: 'gap'; before: number };

/** The share of an item, at each side, that counts as the gap beside it. */
export const GAP_EDGE_FRACTION = 0.25;

/**
 * Tells onto-vs-gap from the pointer on one axis (x for columns, y for rows); `rects` are in order. The outer quarter of
 * an item, on either side, is the gap on that side (at the ends: before the first or after the last item), the space
 * between items is a gap, and beyond the first or last item is the gap at that end. The source itself and the gaps right beside it give `null`: there is nothing to do.
 */
export function axisDropZone(pointer: number, rects: readonly AxisRect[], sourceIndex: number): AxisZone | null {
  const last = rects.length - 1;
  const first = rects[0];
  const tail = rects[last];
  if (!first || !tail) {
    return null;
  }
  let zone: AxisZone;
  if (pointer < first.start) {
    zone = { kind: 'gap', before: 0 };
  } else if (pointer > tail.end) {
    zone = { kind: 'gap', before: rects.length };
  } else {
    const index = rects.findIndex((rect) => pointer >= rect.start && pointer <= rect.end);
    if (index === -1) {
      zone = { kind: 'gap', before: rects.findIndex((rect) => rect.start > pointer) };
    } else {
      const rect = rects[index] as AxisRect;
      const edge = (rect.end - rect.start) * GAP_EDGE_FRACTION;
      if (pointer < rect.start + edge) {
        zone = { kind: 'gap', before: index };
      } else if (pointer > rect.end - edge) {
        zone = { kind: 'gap', before: index + 1 };
      } else {
        zone = { kind: 'onto', index };
      }
    }
  }
  if (zone.kind === 'onto') {
    return zone.index === sourceIndex ? null : zone;
  }
  return zone.before === sourceIndex || zone.before === sourceIndex + 1 ? null : zone;
}

/** The index an item ends up at when it is moved into the gap `before`. */
export function gapDestination(before: number, sourceIndex: number): number {
  return before > sourceIndex ? before - 1 : before;
}

/** The axis a weekday or week drag runs along and the index it started at; null for any other drag. `weekNumbers` are in order. */
export function readAxisDrag(sourceData: unknown, weekNumbers: readonly number[]): { axis: 'day' | 'week'; sourceIndex: number } | null {
  const column = readDayColumnDrag(sourceData);
  if (column) {
    return { axis: 'day', sourceIndex: column.dayOfWeek - 1 };
  }
  const week = readWeekDrag(sourceData);
  const index = week ? weekNumbers.indexOf(week.weekNumber) : -1;
  return index === -1 ? null : { axis: 'week', sourceIndex: index };
}

/**
 * The outcome of a finished weekday or week drag, from its pointer zone: onto an item copies the source there, a gap
 * moves the source to that position. `weekNumbers` are in order; a weekday is its index + 1.
 */
export function planAxisDrop(sourceData: unknown, zone: AxisZone | null, weekNumbers: readonly number[]): DropPlan {
  const drag = readAxisDrag(sourceData, weekNumbers);
  if (!drag || !zone) {
    return NONE;
  }
  if (drag.axis === 'day') {
    return zone.kind === 'onto'
      ? { kind: 'copyDay', fromDay: drag.sourceIndex + 1, toDay: zone.index + 1 }
      : { kind: 'moveDay', fromDay: drag.sourceIndex + 1, toDay: gapDestination(zone.before, drag.sourceIndex) + 1 };
  }
  const from = weekNumbers[drag.sourceIndex];
  const to = weekNumbers[zone.kind === 'onto' ? zone.index : gapDestination(zone.before, drag.sourceIndex)];
  if (from === undefined || to === undefined) {
    return NONE;
  }
  return zone.kind === 'onto' ? { kind: 'copyWeek', fromWeekNumber: from, toWeekNumber: to } : { kind: 'reorderWeek', fromWeekNumber: from, toWeekNumber: to };
}
