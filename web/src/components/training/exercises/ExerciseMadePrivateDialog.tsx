import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ExternalLink, Loader2 } from 'lucide-react';
import { PublicWorkoutResolution } from '@/api/generated';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { PublicWorkoutRef } from '@/components/training/exercises/ExerciseDrawerModel';

/** `madePrivate`: the exercise is becoming private. `deleted`: it is being deleted. */
export type ExerciseWorkoutPromptMode = 'madePrivate' | 'deleted';

interface Props {
  open: boolean;
  /** Defaults to `madePrivate`. */
  mode?: ExerciseWorkoutPromptMode;
  exerciseName: string;
  /** The caller's workouts that use the exercise: Public ones only in `madePrivate`, Public and Private in `deleted`. */
  workouts: (PublicWorkoutRef & { isPublic?: boolean })[];
  /** The choice being sent, or null while the prompt waits for one. Both choices are locked while one is in flight. */
  resolving: PublicWorkoutResolution | null;
  onResolve: (resolution: PublicWorkoutResolution) => void;
  /** "Edit the workouts first", the X and a tap away: nothing is written and the drawer stays open. */
  onCancel: () => void;
}

/**
 * Asks what happens to the caller's own Public workouts when an exercise they use becomes private. The workouts open
 * in a new tab so the coach can look at them without losing the drawer.
 */
export default function ExerciseMadePrivateDialog({
  open,
  mode = 'madePrivate',
  exerciseName,
  workouts,
  resolving,
  onResolve,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const busy = resolving !== null;
  const deleted = mode === 'deleted';
  const copy = deleted ? 'exercisesPage.drawer.deleteWorkoutsDialog' : 'exercisesPage.drawer.madePrivateDialog';

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) {
          onCancel();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${copy}.title`)}</DialogTitle>
          <DialogDescription>{t(`${copy}.description`, { name: exerciseName })}</DialogDescription>
        </DialogHeader>

        <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto" aria-label={t(`${copy}.workouts`)}>
          {workouts.map((workout) => (
            <li key={workout.workoutId} className="flex items-center gap-2">
              <Link
                to={`/workouts/${encodeURIComponent(workout.workoutId)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 text-body font-semibold text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="truncate">{workout.name}</span>
                <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
              {deleted && workout.isPublic && (
                <span className="shrink-0 rounded-md bg-tag-chip px-2 py-0.5 text-meta font-semibold text-tag-chip-foreground">
                  {t(`${copy}.public`)}
                </span>
              )}
            </li>
          ))}
        </ul>

        {deleted ? (
          <p className="text-body text-muted-foreground">{t(`${copy}.keepCopyHint`)}</p>
        ) : (
          <p className="text-body text-muted-foreground">{t('exercisesPage.drawer.madePrivateDialog.otherCoaches')}</p>
        )}

        <DialogFooter className="sm:flex-wrap">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            {t(`${copy}.cancel`)}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onResolve(PublicWorkoutResolution.RemoveFromWorkouts)}
          >
            {resolving === PublicWorkoutResolution.RemoveFromWorkouts && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(`${copy}.remove`)}
          </Button>
          <Button type="button" disabled={busy} onClick={() => onResolve(PublicWorkoutResolution.MakeWorkoutsPrivate)}>
            {resolving === PublicWorkoutResolution.MakeWorkoutsPrivate && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(deleted ? `${copy}.keepCopy` : `${copy}.makePrivate`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
