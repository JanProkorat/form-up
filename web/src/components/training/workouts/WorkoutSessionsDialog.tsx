import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { PublicSessionResolution } from '@/api/generated';
import UsageLinkList from '@/components/training/UsageLinkList';
import type { PublicSessionRef } from '@/components/training/exercises/ExerciseDrawerModel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** `madePrivate`: the workout is becoming private. `deleted`: it is being deleted. */
export type WorkoutSessionsPromptMode = 'madePrivate' | 'deleted';

interface Props {
  open: boolean;
  mode: WorkoutSessionsPromptMode;
  workoutName: string;
  /** The caller's sessions that link the workout: Public ones only in `madePrivate`, Public and Private in `deleted`. */
  sessions: (PublicSessionRef & { isPublic?: boolean })[];
  /** The choice being sent, or null while the prompt waits for one. Both choices are locked while one is in flight. */
  resolving: PublicSessionResolution | null;
  onResolve: (resolution: PublicSessionResolution) => void;
  /** Cancel, the X and a tap away: nothing is written. */
  onCancel: () => void;
}

/** Asks what happens to the caller's own sessions that link a workout becoming private or being deleted. */
export default function WorkoutSessionsDialog({ open, mode, workoutName, sessions, resolving, onResolve, onCancel }: Props) {
  const { t } = useTranslation();
  const busy = resolving !== null;
  const deleted = mode === 'deleted';
  const copy = deleted ? 'workoutsPage.sessionsDialog.deleted' : 'workoutsPage.sessionsDialog.madePrivate';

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
          <DialogTitle>{t(`${copy}.title`)}</DialogTitle>
          <DialogDescription>{t(`${copy}.description`, { name: workoutName })}</DialogDescription>
        </DialogHeader>

        <UsageLinkList
          label={t(`${copy}.sessions`)}
          publicLabel={deleted ? t('workoutsPage.sessionsDialog.public') : undefined}
          links={sessions.map((session) => ({
            id: session.sessionId,
            name: session.name,
            to: `/sessions/${encodeURIComponent(session.sessionId)}`,
            isPublic: session.isPublic,
          }))}
        />

        <p className="text-body text-muted-foreground">{t(`${copy}.hint`)}</p>

        <DialogFooter className="sm:flex-wrap">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            {t(`${copy}.cancel`)}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onResolve(PublicSessionResolution.RemoveFromSessions)}
          >
            {resolving === PublicSessionResolution.RemoveFromSessions && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(`${copy}.remove`)}
          </Button>
          <Button type="button" disabled={busy} onClick={() => onResolve(PublicSessionResolution.MakeSessionsPrivate)}>
            {resolving === PublicSessionResolution.MakeSessionsPrivate && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t(`${copy}.keep`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
