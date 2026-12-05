import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { MAX_STEPS } from '@/components/training/exercises/ExerciseDrawerModel';

interface Props {
  steps: string[];
  onChange: (steps: string[]) => void;
  /** Rows to outline in red after a failed validation. */
  invalidIndexes?: number[];
  /** Outline the "Add step" row, e.g. when the list is over the cap. */
  listInvalid?: boolean;
  disabled?: boolean;
}

/** The numbered how-to steps: edit, reorder with the arrows, remove, and add up to the cap. */
export default function InstructionStepsEditor({
  steps,
  onChange,
  invalidIndexes = [],
  listInvalid = false,
  disabled = false,
}: Props) {
  const { t } = useTranslation();

  function update(index: number, value: string) {
    onChange(steps.map((step, position) => (position === index ? value : step)));
  }

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= steps.length) {
      return;
    }
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-3">
      {steps.map((step, index) => {
        const number = index + 1;
        return (
          // Rows are positional and fully controlled, so the index is a stable key.
          <div key={index} className="flex items-start gap-3">
            <span
              className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-meta font-semibold text-primary-foreground"
              aria-hidden="true"
            >
              {number}
            </span>
            <Textarea
              value={step}
              rows={1}
              disabled={disabled}
              aria-label={t('exercisesPage.drawer.steps.step', { number })}
              aria-invalid={invalidIndexes.includes(index)}
              className="min-h-10 flex-1 resize-none py-2 text-copy field-sizing-content"
              onChange={(event) => update(index, event.target.value)}
            />
            {!disabled && (
              <div className="mt-1.5 flex shrink-0 gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label={t('exercisesPage.drawer.steps.moveUp', { number })}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === steps.length - 1}
                  aria-label={t('exercisesPage.drawer.steps.moveDown', { number })}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('exercisesPage.drawer.steps.remove', { number })}
                  onClick={() => onChange(steps.filter((_, position) => position !== index))}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        );
      })}

      {!disabled && (
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={steps.length >= MAX_STEPS}
            aria-invalid={listInvalid}
            className={cn('border-dashed font-semibold', listInvalid && 'border-error')}
            onClick={() => onChange([...steps, ''])}
          >
            <Plus aria-hidden="true" />
            {t('exercisesPage.drawer.steps.add')}
          </Button>
          {steps.length >= MAX_STEPS && (
            <span className="text-meta text-muted-foreground">
              {t('exercisesPage.drawer.steps.limit', { max: MAX_STEPS })}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
