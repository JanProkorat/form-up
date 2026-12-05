export interface ExerciseDrawerSlotProps {
  open: boolean;
  /** The exercise to show; `null` means a new exercise. */
  exerciseId: string | null;
  onClose: () => void;
}

/** Placeholder for the exercise drawer; the drawer task fills this in. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the props are the contract the drawer will use
export default function ExerciseDrawerSlot(_props: ExerciseDrawerSlotProps) {
  return null;
}
