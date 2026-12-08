import { Trans, useTranslation } from 'react-i18next';
import { Loader2, TriangleAlert } from 'lucide-react';
import { WorkoutAttentionReason, type WorkoutAttentionDto } from '@/api/generated';
import { Button } from '@/components/ui/button';

interface Props {
  notes: WorkoutAttentionDto[];
  dismissing: boolean;
  onDismiss: () => void;
}

/** The note's reason as a message key; a reason this build does not know falls back to the generic line. */
function lineKey(reason: WorkoutAttentionReason | undefined): string {
  switch (reason) {
    case WorkoutAttentionReason.ExerciseCopied:
      return 'copied';
    case WorkoutAttentionReason.MadePrivate:
      return 'madePrivate';
    case WorkoutAttentionReason.ExerciseRemoved:
      return 'removed';
    default:
      return 'other';
  }
}

/**
 * The amber strip above the exercises of the owner's workout: one line per exercise change they have not handled yet,
 * and "Dismiss". The lines name the exercise, never the coach who made it private.
 */
export default function WorkoutAttentionBanner({ notes, dismissing, onDismiss }: Props) {
  const { t } = useTranslation();
  if (notes.length === 0) {
    return null;
  }
  return (
    <div
      role="status"
      data-testid="workout-attention-banner"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border border-caution-ink/40 bg-caution-soft px-4 py-3 text-body text-caution-ink"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <ul className="flex min-w-0 flex-1 flex-col gap-1 max-sm:basis-[calc(100%-2rem)]">
        {notes.map((note, index) => (
          <li key={`${note.reason}:${note.copyId ?? note.exerciseName}:${index}`}>
            <Trans
              i18nKey={`workoutsPage.attention.banner.${lineKey(note.reason)}`}
              values={{ name: note.exerciseName ?? '' }}
              components={{ b: <b className="font-semibold" /> }}
            />
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" className="max-sm:ml-7" disabled={dismissing} onClick={onDismiss}>
        {dismissing && <Loader2 className="animate-spin" aria-hidden="true" />}
        {t('workoutsPage.attention.banner.dismiss')}
      </Button>
    </div>
  );
}
