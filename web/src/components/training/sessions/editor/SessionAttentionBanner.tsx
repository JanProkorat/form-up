import { Trans, useTranslation } from 'react-i18next';
import { Loader2, TriangleAlert } from 'lucide-react';
import { SessionAttentionReason, type SessionAttentionDto } from '@/api/generated';
import { Button } from '@/components/ui/button';

interface Props {
  notes: SessionAttentionDto[];
  dismissing: boolean;
  onDismiss: () => void;
}

/** The note's reason as a message key; a reason this build does not know falls back to the generic line. */
function lineKey(note: SessionAttentionDto): string {
  switch (note.reason) {
    case SessionAttentionReason.ExerciseCopied:
      return 'copied';
    case SessionAttentionReason.MadePrivate:
      // A workout going private carries workoutName; an exercise copy carries exerciseName.
      return note.exerciseName ? 'madePrivate' : note.workoutName ? 'madePrivateWorkout' : 'madePrivate';
    case SessionAttentionReason.ExerciseRemoved:
      return 'removed';
    case SessionAttentionReason.WorkoutUnlinked:
      return 'workoutUnlinked';
    case SessionAttentionReason.WorkoutRemoved:
      return 'workoutRemoved';
    default:
      return 'other';
  }
}

/**
 * The amber strip above the blocks of the owner's session: one line per exercise or workout change they have not
 * handled yet, and "Dismiss". The lines name the exercise or workout, never the coach who changed it.
 */
export default function SessionAttentionBanner({ notes, dismissing, onDismiss }: Props) {
  const { t } = useTranslation();
  if (notes.length === 0) {
    return null;
  }
  return (
    <div
      role="status"
      data-testid="session-attention-banner"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border border-caution-ink/40 bg-caution-soft px-4 py-3 text-body text-caution-ink"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <ul className="flex min-w-0 flex-1 flex-col gap-1 max-sm:basis-[calc(100%-2rem)]">
        {notes.map((note, index) => (
          <li key={`${note.reason}:${note.copyId ?? note.exerciseName ?? note.workoutName}:${index}`}>
            <Trans
              i18nKey={`sessionsPage.attention.banner.${lineKey(note)}`}
              values={{ name: note.exerciseName ?? note.workoutName ?? '' }}
              components={{ b: <b className="font-semibold" /> }}
            />
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" className="max-sm:ml-7" disabled={dismissing} onClick={onDismiss}>
        {dismissing && <Loader2 className="animate-spin" aria-hidden="true" />}
        {t('sessionsPage.attention.banner.dismiss')}
      </Button>
    </div>
  );
}
