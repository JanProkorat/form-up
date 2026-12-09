import { WORKOUT_DRAG, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import { locateSession, type TemplateDoc } from '@/components/training/templates/editor/templateEditorModel';

/** `type` of a library session's drag. */
export const LIBRARY_SESSION_DRAG = 'library-session';
/** `type` of a session chip's drag (move, or copy with Alt). */
export const CHIP_DRAG = 'template-session-chip';
/** Drag types a day cell takes. Library exercises are not accepted: the Program view has no drop for them. */
export const DAY_ACCEPTS = [LIBRARY_SESSION_DRAG, WORKOUT_DRAG, CHIP_DRAG];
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

function asRecord(data: unknown): Record<string, unknown> | null {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}

export function readLibrarySessionDrag(data: unknown): LibrarySessionDragData | null {
  const record = asRecord(data);
  return record?.kind === 'library-session' && typeof record.templateId === 'string' && typeof record.name === 'string'
    ? { kind: 'library-session', templateId: record.templateId, name: record.name }
    : null;
}

export function readChipDrag(data: unknown): ChipDragData | null {
  const record = asRecord(data);
  return record?.kind === 'chip' && typeof record.sessionId === 'string' ? { kind: 'chip', sessionId: record.sessionId } : null;
}

const DAY_PREFIX = 'template-day:';
const CHIP_PREFIX = 'template-chip:';

export function dayDropId(weekNumber: number, dayOfWeek: number): string {
  return `${DAY_PREFIX}${weekNumber}:${dayOfWeek}`;
}

export function chipDropId(sessionId: string): string {
  return `${CHIP_PREFIX}${sessionId}`;
}

export type DropTarget = { kind: 'day'; weekNumber: number; dayOfWeek: number } | { kind: 'chip'; sessionId: string };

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
  return id.startsWith(CHIP_PREFIX) ? { kind: 'chip', sessionId: id.slice(CHIP_PREFIX.length) } : null;
}

/** What a finished drag asks the editor to do. Library sources are fetched in full before they are placed. */
export type DropPlan =
  | { kind: 'addLibrarySession'; templateId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'newSessionFromWorkout'; workoutId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'appendWorkout'; workoutId: string; sessionId: string }
  | { kind: 'moveSession' | 'copySession'; sessionId: string; weekNumber: number; dayOfWeek: number }
  | { kind: 'none' };

const NONE: DropPlan = { kind: 'none' };

/**
 * Maps a drag source and a drop target to an outcome. A library session lands as a copy on the day; a workout dropped
 * on a day starts a new session (block A) and dropped on a chip joins it as the next block; a chip moves, or copies
 * with Alt. Library exercises have no drop here.
 */
export function planDrop(doc: TemplateDoc, sourceData: unknown, targetId: unknown, alt: boolean): DropPlan {
  const target = readDropTarget(targetId);
  if (!target) {
    return NONE;
  }
  const librarySession = readLibrarySessionDrag(sourceData);
  const workout = readWorkoutDrag(sourceData);
  const chip = readChipDrag(sourceData);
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
