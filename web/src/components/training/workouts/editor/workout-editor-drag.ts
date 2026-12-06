import { PointerSensor } from '@dnd-kit/dom';
import { dragActivationConstraints } from '@/components/forms/builder/form-builder-drag';

/** `type` of a library exercise's drag. */
export const LIBRARY_DRAG = 'library-exercise';
/** `type` of an exercise row's reorder drag. */
export const ROW_DRAG = 'exercise-row';
/** Droppable id of the whole exercise list: a drop below the last row or into an empty workout. */
export const LIST_ID = 'workout-exercise-list';

/** Library rows drag as a whole, except children marked `data-no-drag` (the add button). */
export const LIBRARY_SENSORS = [
  PointerSensor.configure({
    activationConstraints: dragActivationConstraints,
    preventActivation: (event) => event.target instanceof Element && event.target.closest('[data-no-drag]') !== null,
  }),
];

export interface LibraryDragData {
  kind: 'library';
  exerciseId: string;
  name: string;
}

export interface RowDragData {
  kind: 'row';
  key: string;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}

export function readLibraryDrag(data: unknown): LibraryDragData | null {
  const record = asRecord(data);
  return record?.kind === 'library' && typeof record.exerciseId === 'string' && typeof record.name === 'string'
    ? { kind: 'library', exerciseId: record.exerciseId, name: record.name }
    : null;
}

export function readRowDrag(data: unknown): RowDragData | null {
  const record = asRecord(data);
  return record?.kind === 'row' && typeof record.key === 'string' ? { kind: 'row', key: record.key } : null;
}
