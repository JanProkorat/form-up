import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MAX_SESSIONS_PER_WEEK } from '@/components/training/templates/editor/templateEditorModel';

export type CopyChoice = 'replace' | 'append';

/** A weekday or week Alt-dropped onto a filled one. */
export interface CopyDropRequest {
  axis: 'day' | 'week';
  /** Display names of the dragged and the target weekday or week. */
  from: string;
  to: string;
  /** Names of the weeks each choice would leave out because they would pass the weekly session cap. */
  skippedAppend: string[];
  skippedReplace: string[];
  /** Append would pass the cap in the target week (a week copy): it is disabled. */
  appendBlocked: boolean;
}

interface Props {
  /** The pending copy; null keeps the dialog closed. */
  drop: CopyDropRequest | null;
  onChoose: (choice: CopyChoice) => void;
  onCancel: () => void;
}

/** Asks what a weekday or week copied onto a filled one should do. Escape and Cancel change nothing. */
export default function TemplateCopyDropDialog({ drop, onChoose, onCancel }: Props) {
  const { t } = useTranslation();
  const from = drop?.from ?? '';
  const to = drop?.to ?? '';
  const max = MAX_SESSIONS_PER_WEEK;

  return (
    <Dialog open={drop !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent showCloseButton={false} className="max-w-115" data-testid="template-copy-dialog">
        <DialogHeader>
          <DialogTitle>{t('trainingTemplates.editor.copyDrop.title', { to })}</DialogTitle>
          <DialogDescription>
            <Trans
              i18nKey={drop?.axis === 'week' ? 'trainingTemplates.editor.copyDrop.bodyWeek' : 'trainingTemplates.editor.copyDrop.bodyDay'}
              values={{ from, to }}
              components={{ b: <b className="font-semibold text-ink" /> }}
            />
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 rounded-xl bg-training-soft px-3 py-2.5 text-meta text-ink">
          <span>
            <b>{t('trainingTemplates.editor.copyDrop.replaceLabel')}</b>
            {' — '}
            {t('trainingTemplates.editor.copyDrop.replaceBody', { from, to })}
          </span>
          <span>
            <b>{t('trainingTemplates.editor.copyDrop.appendLabel')}</b>
            {' — '}
            {t('trainingTemplates.editor.copyDrop.appendBody', { from, to })}
          </span>
        </div>

        {drop && (drop.skippedAppend.length > 0 || drop.skippedReplace.length > 0 || drop.appendBlocked) && (
          <ul data-testid="template-copy-skipped" className="flex flex-col gap-1 text-meta text-destructive">
            {drop.appendBlocked && <li>{t('trainingTemplates.editor.copyDrop.appendBlocked', { to, max })}</li>}
            {drop.skippedAppend.length > 0 && (
              <li>{t('trainingTemplates.editor.copyDrop.skippedAppend', { weeks: drop.skippedAppend.join(', '), max })}</li>
            )}
            {drop.skippedReplace.length > 0 && (
              <li>{t('trainingTemplates.editor.copyDrop.skippedReplace', { weeks: drop.skippedReplace.join(', '), max })}</li>
            )}
          </ul>
        )}

        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={drop?.appendBlocked === true} onClick={() => onChoose('append')}>
              {t('trainingTemplates.editor.copyDrop.appendLabel')}
            </Button>
            <Button type="button" onClick={() => onChoose('replace')}>
              {t('trainingTemplates.editor.copyDrop.replaceLabel')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
