import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

interface Props {
  open: boolean;
  /** The week the session sits in: not offered. */
  currentWeek: number;
  weekNumbers: readonly number[];
  /** "Monday", for the description. */
  dayName: string;
  sessionName: string;
  onCancel: () => void;
  onConfirm: (weekNumbers: number[]) => void;
}

/** Picks the weeks a session is copied to (the same weekday in each). */
export default function TemplateCopyWeeksDialog({ open, currentWeek, weekNumbers, dayName, sessionName, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  const { texts } = usePlanEditorHost();
  const [chosen, setChosen] = useState<number[]>([]);
  const others = weekNumbers.filter((week) => week !== currentWeek);

  function toggle(week: number, checked: boolean) {
    setChosen((current) => (checked ? [...current, week] : current.filter((candidate) => candidate !== week)));
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setChosen([]);
          onCancel();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('trainingTemplates.editor.sessionView.copy.title')}</DialogTitle>
          <DialogDescription>{t('trainingTemplates.editor.sessionView.copy.description', { name: sessionName, day: dayName })}</DialogDescription>
        </DialogHeader>

        {others.length === 0 ? (
          <p className="text-body text-muted-foreground">{t(texts.noOtherWeeks)}</p>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{t('trainingTemplates.editor.sessionView.copy.weeks')}</legend>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setChosen(others)}>
                {t('trainingTemplates.editor.sessionView.copy.all')}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setChosen([])}>
                {t('trainingTemplates.editor.sessionView.copy.none')}
              </Button>
            </div>
            <ul className="grid grid-cols-2 gap-2 @min-[28rem]:grid-cols-3">
              {others.map((week) => (
                <li key={week} className="flex items-center gap-2">
                  <Checkbox id={`copy-week-${week}`} checked={chosen.includes(week)} onCheckedChange={(checked) => toggle(week, checked === true)} />
                  <Label htmlFor={`copy-week-${week}`} className="text-copy font-semibold text-ink">
                    {t('trainingTemplates.editor.program.week', { number: week })}
                  </Label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setChosen([]);
              onCancel();
            }}
          >
            {t('trainingTemplates.editor.sessionView.copy.cancel')}
          </Button>
          <Button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => {
              const picked = [...chosen].sort((a, b) => a - b);
              setChosen([]);
              onConfirm(picked);
            }}
          >
            {t('trainingTemplates.editor.sessionView.copy.confirm', { count: chosen.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
