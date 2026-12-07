import { LIBRARY_DRAG, ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';

/** `type` of a block's reorder drag. */
export const BLOCK_DRAG = 'session-block';
/** `type` of a library workout's drag. */
export const WORKOUT_DRAG = 'library-workout';
/** Droppable id of the whole block list: a drop below the last block or into an empty session. */
export const BLOCKS_LIST_ID = 'session-block-list';
/** Drag types a block (or the list) takes. */
export const BLOCK_ACCEPTS = [BLOCK_DRAG, WORKOUT_DRAG, LIBRARY_DRAG, ROW_DRAG];

export interface WorkoutDragData {
  kind: 'workout';
  workoutId: string;
  name: string;
}

export interface BlockDragData {
  kind: 'block';
  key: string;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}

export function readWorkoutDrag(data: unknown): WorkoutDragData | null {
  const record = asRecord(data);
  return record?.kind === 'workout' && typeof record.workoutId === 'string' && typeof record.name === 'string'
    ? { kind: 'workout', workoutId: record.workoutId, name: record.name }
    : null;
}

export function readBlockDrag(data: unknown): BlockDragData | null {
  const record = asRecord(data);
  return record?.kind === 'block' && typeof record.key === 'string' ? { kind: 'block', key: record.key } : null;
}
