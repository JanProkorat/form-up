import { WORKOUT_DRAG, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import { LIBRARY_DRAG, readLibraryDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import { locateSession, type TemplateDoc } from '@/components/training/templates/editor/templateEditorModel';

/** `type` of a library session's drag. */
export const LIBRARY_SESSION_DRAG = 'library-session';
/** `type` of a session chip's drag (move, or copy with Alt). */
export const CHIP_DRAG = 'template-session-chip';
/** `type` of a week row's drag (reorder). */
export const WEEK_DRAG = 'template-week';
/** `type` of a library template's drag (copy its weeks from a week on). */
export const LIBRARY_TEMPLATE_DRAG = 'library-template';
/** `type` of a weekday header's drag (move or copy that weekday in every week). */
export const DAY_COLUMN_DRAG = 'template-day-column';
/** Drag types a weekday header takes: another weekday header. */
export const DAY_HEADER_ACCEPTS = [DAY_COLUMN_DRAG];
/** Drag types a week row takes: another week to reorder, or a library template. Day cells and chips do not take them. */
export const WEEK_ACCEPTS = [WEEK_DRAG, LIBRARY_TEMPLATE_DRAG];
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
const HEADER_PREFIX = 'template-day-header:';

export function dayHeaderDropId(dayOfWeek: number): string {
  return `${HEADER_PREFIX}${dayOfWeek}`;
}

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
  | { kind: 'week'; weekNumber: number }
  | { kind: 'dayHeader'; dayOfWeek: number };

/** Reads a droppable id back into the day, chip, week or weekday header it names. */
export function readDropTarget(id: unknown): DropTarget | null {
  if (typeof id !== 'string') {
    return null;
  }
  if (id.startsWith(HEADER_PREFIX)) {
    const day = Number(id.slice(HEADER_PREFIX.length));
    return Number.isFinite(day) ? { kind: 'dayHeader', dayOfWeek: day } : null;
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
 * dropped on a day starts a new session and has no drop on a chip or a week; a chip moves, or copies with Alt.
 * `index` is where a placed session lands among the day's sessions, not counting a dragged chip; none means the end.
 */
export function planDrop(doc: TemplateDoc, sourceData: unknown, targetId: unknown, alt: boolean, index?: number): DropPlan {
  const target = readDropTarget(targetId);
  if (!target) {
    return NONE;
  }
  const dayColumn = readDayColumnDrag(sourceData);
  if (dayColumn) {
    if (target.kind !== 'dayHeader' || target.dayOfWeek === dayColumn.dayOfWeek) {
      return NONE;
    }
    return { kind: alt ? 'copyDay' : 'moveDay', fromDay: dayColumn.dayOfWeek, toDay: target.dayOfWeek };
  }
  if (target.kind === 'dayHeader') {
    return NONE;
  }
  const libraryTemplate = readLibraryTemplateDrag(sourceData);
  const weekDrag = readWeekDrag(sourceData);
  if (libraryTemplate || weekDrag) {
    // A day or chip under the pointer counts as its week.
    const weekNumber = target.kind === 'chip' ? locateSession(doc, target.sessionId)?.weekNumber : target.weekNumber;
    if (weekNumber === undefined) {
      return NONE;
    }
    if (libraryTemplate) {
      return { kind: 'applyTemplate', templateId: libraryTemplate.templateId, weekNumber };
    }
    const fromWeekNumber = weekDrag?.weekNumber ?? weekNumber;
    // Alt copies the week; a week dropped on itself does nothing.
    if (alt) {
      return fromWeekNumber === weekNumber ? NONE : { kind: 'copyWeek', fromWeekNumber, toWeekNumber: weekNumber };
    }
    return { kind: 'reorderWeek', fromWeekNumber, toWeekNumber: weekNumber };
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
