import { useTranslation } from 'react-i18next';
import type { Blocker } from 'react-router-dom';
import { Check, ChevronLeft, Loader2 } from 'lucide-react';
import { WorkoutFormat, type WodConfig } from '@/api/generated';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  name: string;
  format: WorkoutFormat;
  formatConfig: WodConfig | undefined;
  /** Another trainer's workout: no Save and no save status. */
  readOnly: boolean;
  dirty: boolean;
  saving: boolean;
  /** Save is held back, e.g. after a version conflict. */
  saveDisabled: boolean;
  onBack: () => void;
  onSave: () => void;
}

/** Back button, breadcrumb, the workout's name and format chip, save status and Save. */
export default function WorkoutEditorHeader({
  name,
  format,
  formatConfig,
  readOnly,
  dirty,
  saving,
  saveDisabled,
  onBack,
  onSave,
}: Props) {
  const { t } = useTranslation();
  return (
    <header className="@container min-h-editor-header flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-6 py-2.5">
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="size-7.5 shrink-0"
          aria-label={t('workoutsPage.editor.back')}
          title={t('workoutsPage.editor.back')}
          onClick={onBack}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <button
          type="button"
          onClick={onBack}
          className="hidden shrink-0 text-copy text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 @min-[44rem]:inline"
        >
          {t('workoutsPage.title')}
        </button>
        <span className="hidden text-copy text-muted-foreground @min-[44rem]:inline" aria-hidden="true">
          /
        </span>
        <h1 className="min-w-24 flex-1 truncate font-display text-auth-title font-semibold text-ink" title={name}>
          {name.trim() === '' ? t('workoutsPage.editor.untitled') : name}
        </h1>
      </div>
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <WorkoutFormatChip workout={{ format, formatConfig }} />
        {!readOnly && (
          <span role="status" data-testid="save-status" className="flex shrink-0 items-center gap-1.5 text-body whitespace-nowrap text-muted-foreground">
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {t('workoutsPage.editor.status.saving')}
              </>
            ) : dirty ? (
              t('workoutsPage.editor.status.unsaved')
            ) : (
              <>
                <Check className="size-4" aria-hidden="true" />
                {t('workoutsPage.editor.status.saved')}
              </>
            )}
          </span>
        )}
        {!readOnly && (
          <Button type="button" className="h-7.5 shrink-0 px-3" disabled={!dirty || saving || saveDisabled} onClick={onSave}>
            <Check aria-hidden="true" />
            {t('workoutsPage.editor.save')}
          </Button>
        )}
      </div>
    </header>
  );
}

interface LeaveProps {
  blocker: Blocker;
  /** Replaces the text that names a workout. */
  body?: string;
}

/** Asks whether to leave the editor with unsaved edits; shown while the router holds the navigation. */
export function WorkoutLeaveDialog({ blocker, body }: LeaveProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open && blocker.state === 'blocked') {
          blocker.reset();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('workoutsPage.editor.leave.title')}</DialogTitle>
          <DialogDescription>{body ?? t('workoutsPage.editor.leave.body')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => blocker.state === 'blocked' && blocker.reset()}>
            {t('workoutsPage.editor.leave.stay')}
          </Button>
          <Button type="button" variant="destructive" onClick={() => blocker.state === 'blocked' && blocker.proceed()}>
            {t('workoutsPage.editor.leave.discard')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
