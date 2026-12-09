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

/** Reads a droppable id back into the day or chip it names. */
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
  | { kind: 'addLibrarySession'; templateId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'newSessionFromWorkout'; workoutId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'newSessionFromExercise'; exerciseId: string; name: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'appendWorkout'; workoutId: string; sessionId: string }
  | { kind: 'applyTemplate'; templateId: string; weekNumber: number }
  | { kind: 'reorderWeek'; fromWeekNumber: number; toWeekNumber: number }
  | { kind: 'moveSession' | 'copySession'; sessionId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'none' };

const NONE: DropPlan = { kind: 'none' };

/**
 * Maps a drag source and a drop target to an outcome. A library session lands as a copy on the day; a workout dropped
 * on a day starts a new session (block A) and dropped on a chip joins it as the next block; a library exercise
 * dropped on a day starts a new session and has no drop on a chip or a week; a chip moves, or copies with Alt.
 */
export function planDrop(doc: TemplateDoc, sourceData: unknown, targetId: unknown, alt: boolean): DropPlan {
  const target = readDropTarget(targetId);
  if (!target) {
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
    return libraryTemplate
      ? { kind: 'applyTemplate', templateId: libraryTemplate.templateId, weekNumber }
      : { kind: 'reorderWeek', fromWeekNumber: weekDrag?.weekNumber ?? weekNumber, toWeekNumber: weekNumber };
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
      ? { kind: 'newSessionFromExercise', exerciseId: exercise.exerciseId, name: exercise.name, weekNumber: target.weekNumber, dayOfWeek: target.dayOfWeek }
      : NONE;
  }
  const place = target.kind === 'day' ? target : locateSession(doc, target.sessionId);
  if (!place) {
    return NONE;
  }
  if (librarySession) {
    return { kind: 'addLibrarySession', templateId: librarySession.templateId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek };
  }
  if (workout) {
    return target.kind === 'chip'
      ? { kind: 'appendWorkout', workoutId: workout.workoutId, sessionId: target.sessionId }
      : { kind: 'newSessionFromWorkout', workoutId: workout.workoutId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek };
  }
  if (chip) {
    return { kind: alt ? 'copySession' : 'moveSession', sessionId: chip.sessionId, weekNumber: place.weekNumber, dayOfWeek: place.dayOfWeek };
  }
  return NONE;
}
