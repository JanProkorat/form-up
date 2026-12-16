import { BLOCKS_LIST_ID, WORKOUT_DRAG, readBlockDrag, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import type { SessionBlock } from '@/components/training/sessions/editor/sessionEditorModel';
import { LIBRARY_SESSION_DRAG, readLibrarySessionDrag } from '@/components/training/templates/editor/template-editor-drag';
import { LIBRARY_DRAG, readLibraryDrag, readRowDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';

/** Droppable id of the empty custom session's drop zone. */
export const SESSION_EMPTY_DROP_ID = 'template-session-empty';
/** Droppable id of the session popover's drop zone. */
export const SESSION_POPOVER_DROP_ID = 'template-session-popover';
/** Drag types the session popover takes: workouts and exercises become its blocks. */
export const SESSION_POPOVER_ACCEPTS = [WORKOUT_DRAG, LIBRARY_DRAG];
/** Drag types the empty custom session takes: a saved session replaces it, workouts and exercises become its blocks. */
export const SESSION_EMPTY_ACCEPTS = [LIBRARY_SESSION_DRAG, WORKOUT_DRAG, LIBRARY_DRAG];

/** True when a drag was released over the open session popover, which covers the grid days beneath it. */
export function releasedOverPopover(point: { x: number; y: number } | null | undefined): boolean {
  const popover = point ? document.querySelector('[data-session-popover]') : null;
  if (!point || !popover) {
    return false;
  }
  const box = popover.getBoundingClientRect();
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

/** What a finished drag asks a session to do. Indexes refer to the blocks of the open session. */
export type SessionDropPlan =
  | { kind: 'addWorkout'; workoutId: string; at: number }
  | { kind: 'addExercise'; ref: ExerciseRef; at: number }
  | { kind: 'replaceWithLibrarySession'; templateId: string }
  | { kind: 'moveBlock'; from: number; to: number }
  | { kind: 'moveRow'; blockKey: string; from: number; to: number }
  | { kind: 'none' };

const NONE: SessionDropPlan = { kind: 'none' };

/** The index of the block a drop landed on: the block itself, the block holding the row it landed on, or the end. */
export function dropIndex(blocks: readonly SessionBlock[], targetId: unknown): number {
  if (targetId === BLOCKS_LIST_ID || targetId === SESSION_EMPTY_DROP_ID || targetId === SESSION_POPOVER_DROP_ID) {
    return blocks.length;
  }
  const direct = blocks.findIndex((block) => block.key === targetId);
  return direct !== -1 ? direct : blocks.findIndex((block) => block.exercises.some((exercise) => exercise.key === targetId));
}

/** Maps a drag source and a drop target inside a session to an outcome; mirrors the Sessions editor's drop rules. */
export function planSessionDrop(blocks: readonly SessionBlock[], sourceData: unknown, targetId: unknown): SessionDropPlan {
  if (targetId === undefined || targetId === null) {
    return NONE;
  }
  const at = dropIndex(blocks, targetId);
  const librarySession = readLibrarySessionDrag(sourceData);
  if (librarySession) {
    return targetId === SESSION_EMPTY_DROP_ID ? { kind: 'replaceWithLibrarySession', templateId: librarySession.templateId } : NONE;
  }
  const workout = readWorkoutDrag(sourceData);
  if (workout) {
    return at === -1 ? NONE : { kind: 'addWorkout', workoutId: workout.workoutId, at };
  }
  const library = readLibraryDrag(sourceData);
  if (library) {
    return at === -1 ? NONE : { kind: 'addExercise', ref: { exerciseId: library.exerciseId, name: library.name }, at };
  }
  const block = readBlockDrag(sourceData);
  if (block) {
    const from = blocks.findIndex((candidate) => candidate.key === block.key);
    const to = targetId === BLOCKS_LIST_ID ? blocks.length - 1 : at;
    return from === -1 || to === -1 ? NONE : { kind: 'moveBlock', from, to };
  }
  const row = readRowDrag(sourceData);
  if (row) {
    // A row only reorders inside its own block.
    const owner = blocks.find((candidate) => candidate.exercises.some((exercise) => exercise.key === row.key));
    const from = owner?.exercises.findIndex((exercise) => exercise.key === row.key) ?? -1;
    const to = owner?.exercises.findIndex((exercise) => exercise.key === targetId) ?? -1;
    return owner && from !== -1 && to !== -1 ? { kind: 'moveRow', blockKey: owner.key, from, to } : NONE;
  }
  return NONE;
}

/** What one open session (in the popover or the Day view) lets the editor shell do with library "+" buttons and drops. */
export interface SessionViewActions {
  /** Appends a library workout as the next block. */
  addWorkout: (workoutId: string) => void;
  /** Appends a library exercise as the next block. */
  addExercise: (ref: ExerciseRef) => void;
  /** Replaces the empty custom session with a library session. Returns false when the view has no empty session to replace. */
  addLibrarySession: (templateId: string) => boolean;
  /** Handles a finished drag. */
  drop: (sourceData: unknown, targetId: unknown) => void;
}

/** The actions of every mounted session, by session id (the draft's id for a new session). */
export type SessionActionsRegistry = Map<string, SessionViewActions>;
