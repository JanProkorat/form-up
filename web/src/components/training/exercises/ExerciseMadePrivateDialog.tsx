import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { PublicWorkoutResolution } from '@/api/generated';
import UsageLinkList from '@/components/training/UsageLinkList';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { PublicSessionRef, PublicWorkoutRef } from '@/components/training/exercises/ExerciseDrawerModel';

/** `madePrivate`: the exercise is becoming private. `deleted`: it is being deleted. */
export type ExerciseWorkoutPromptMode = 'madePrivate' | 'deleted';

interface Props {
  open: boolean;
  /** Defaults to `madePrivate`. */
  mode?: ExerciseWorkoutPromptMode;
  exerciseName: string;
  /** The caller's workouts that use the exercise: Public ones only in `madePrivate`, Public and Private in `deleted`. */
  workouts: (PublicWorkoutRef & { isPublic?: boolean })[];
  /** The caller's sessions that use the exercise, picked the same way as `workouts`. */
  sessions?: (PublicSessionRef & { isPublic?: boolean })[];
  /** The choice being sent, or null while the prompt waits for one. Both choices are locked while one is in flight. */
  resolving: PublicWorkoutResolution | null;
  onResolve: (resolution: PublicWorkoutResolution) => void;
  /** "Edit the workouts first", the X and a tap away: nothing is written and the drawer stays open. */
  onCancel: () => void;
}

/**
 * Asks what happens to the caller's own workouts and sessions when an exercise they use becomes private or is deleted.
 * The server applies the same choice to both.
 */
export default function ExerciseMadePrivateDialog({
  open,
  mode = 'madePrivate',
  exerciseName,
  workouts,
  sessions = [],
  resolving,
  onResolve,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const busy = resolving !== null;
  const deleted = mode === 'deleted';
  const copy = deleted ? 'exercisesPage.drawer.deleteWorkoutsDialog' : 'exercisesPage.drawer.madePrivateDialog';
  // Sessions in the list switch every line to the "workouts and sessions" wording.
  const key = (name: string) => `${copy}.${name}${sessions.length > 0 ? 'Sessions' : ''}`;
  const bothLists = workouts.length > 0 && sessions.length > 0;
  const publicLabel = deleted ? t(`${copy}.public`) : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) {
          onCancel();
        }
      }}
    >
      <DialogContent className="md:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t(key('title'))}</DialogTitle>
          <DialogDescription>{t(key('description'), { name: exerciseName })}</DialogDescription>
        </DialogHeader>

        <UsageLinkList
          label={t(`${copy}.workouts`)}
          showLabel={bothLists}
          publicLabel={publicLabel}
          links={workouts.map((workout) => ({
            id: workout.workoutId,
            name: workout.name,
            to: `/workouts/${encodeURIComponent(workout.workoutId)}`,
            isPublic: workout.isPublic,
          }))}
        />
        <UsageLinkList
          label={t(`${copy}.sessions`)}
          showLabel={bothLists}
          publicLabel={deleted ? t(`${copy}.publicSession`) : undefined}
          links={sessions.map((session) => ({
            id: session.sessionId,
            name: session.name,
            to: `/sessions/${encodeURIComponent(session.sessionId)}`,
            isPublic: session.isPublic,
          }))}
        />

        <p className="text-body text-muted-foreground">{t(deleted ? key('keepCopyHint') : key('otherCoaches'))}</p>

        <DialogFooter className="sm:flex-wrap">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            {t(key('cancel'))}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onResolve(PublicWorkoutResolution.RemoveFromWorkouts)}
          >
            {resolving === PublicWorkoutResolution.RemoveFromWorkouts && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(key('remove'))}
          </Button>
          <Button type="button" disabled={busy} onClick={() => onResolve(PublicWorkoutResolution.MakeWorkoutsPrivate)}>
            {resolving === PublicWorkoutResolution.MakeWorkoutsPrivate && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(deleted ? key('keepCopy') : key('makePrivate'))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
