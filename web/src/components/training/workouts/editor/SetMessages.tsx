import { useTranslation } from 'react-i18next';
import { setIssues, type DraftExercise, type DraftSet } from '@/components/training/workouts/editor/workoutEditorModel';

/** Says what is wrong with the marked fields of these sets, each message once. */
export default function SetMessages({
  exercise,
  sets,
  invalid,
  className,
}: {
  exercise: DraftExercise;
  sets: readonly DraftSet[];
  /** The marked field paths; left out, every problem of the sets is said. */
  invalid?: ReadonlySet<string>;
  className?: string;
}) {
  const { t } = useTranslation();
  const keys = new Set(
    sets.flatMap((set) => setIssues(exercise, set).filter((issue) => invalid?.has(issue.path) ?? true).map((issue) => issue.messageKey)),
  );
  if (keys.size === 0) {
    return null;
  }
  return (
    <p className={className ?? 'text-meta text-destructive'}>
      {[...keys].map((key) => t(key)).join(' ')}
    </p>
  );
}
