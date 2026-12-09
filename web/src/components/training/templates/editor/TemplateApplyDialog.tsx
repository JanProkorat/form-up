import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  open: boolean;
  /** The library template being applied. */
  templateName: string;
  onCancel: () => void;
  onAppend: () => void;
  onOverride: () => void;
}

/** Asks how another template's sessions land on one that already has content: next to the existing ones, or instead of them. */
export default function TemplateApplyDialog({ open, templateName, onCancel, onAppend, onOverride }: Props) {
  const { t } = useTranslation();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('trainingTemplates.editor.apply.title', { name: templateName })}</DialogTitle>
          <DialogDescription>{t('trainingTemplates.editor.apply.description')}</DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-2 text-body text-muted-foreground">
          <li>
            <strong className="font-bold text-ink">{t('trainingTemplates.editor.apply.append')}</strong>
            {' · '}
            {t('trainingTemplates.editor.apply.appendHint')}
          </li>
          <li>
            <strong className="font-bold text-ink">{t('trainingTemplates.editor.apply.override')}</strong>
            {' · '}
            {t('trainingTemplates.editor.apply.overrideHint')}
          </li>
        </ul>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('trainingTemplates.editor.apply.cancel')}
          </Button>
          <Button type="button" variant="outline" onClick={onOverride}>
            {t('trainingTemplates.editor.apply.override')}
          </Button>
          <Button type="button" onClick={onAppend}>
            {t('trainingTemplates.editor.apply.append')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
