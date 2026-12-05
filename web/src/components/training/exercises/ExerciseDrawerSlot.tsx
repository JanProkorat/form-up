import { useState } from 'react';
import ExerciseDrawer from '@/components/training/exercises/ExerciseDrawer';

export interface ExerciseDrawerSlotProps {
  open: boolean;
  /** The exercise to show; `null` means a new exercise. */
  exerciseId: string | null;
  onClose: () => void;
  /** Hide the coach's own tags field (the admin system-exercise page has none). Default true. */
  showTags?: boolean;
}

/**
 * The seam the Exercises page mounts. Every opening is a fresh drawer: the counter changes the key, so a
 * reopened drawer never shows the last session's form, errors or half-finished create.
 */
export default function ExerciseDrawerSlot({ open, exerciseId, onClose, showTags }: ExerciseDrawerSlotProps) {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSession((current) => current + 1);
    }
  }

  return <ExerciseDrawer key={`${session}:${exerciseId ?? 'new'}`} open={open} exerciseId={exerciseId} onClose={onClose} showTags={showTags} />;
}
