import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { DAYS_IN_WEEK } from '@/components/training/templates/editor/templateEditorModel';
import { cn } from '@/lib/utils';

const WEEKDAYS = Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1);
const ACTIVE = 'border-ink bg-ink text-primary-foreground';
const IDLE = 'border-line bg-background text-ink hover:bg-muted disabled:hover:bg-background';

interface Props {
  labelledBy: string;
  selected: readonly number[];
  disabled?: boolean;
  /** Letter tiles for the narrow side panel, named pills with a tick for the blank-plan card. */
  variant: 'tiles' | 'pills';
  onToggle: (dayOfWeek: number) => void;
}

/** The seven weekdays as toggles. */
export default function TrainingDayPicker({ labelledBy, selected, disabled = false, variant, onToggle }: Props) {
  const { t } = useTranslation();
  const tiles = variant === 'tiles';
  return (
    <div role="group" aria-labelledby={labelledBy} className={cn('flex gap-1.5', !tiles && 'flex-wrap justify-center')}>
      {WEEKDAYS.map((day) => {
        const active = selected.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={active}
            aria-label={t(`trainingTemplates.editor.days.${day}`)}
            disabled={disabled}
            onClick={() => onToggle(day)}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 border text-copy font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-60',
              tiles ? 'size-10 rounded-lg' : 'h-9 rounded-full px-3.5',
              active ? ACTIVE : IDLE,
            )}
          >
            {!tiles && active && <Check className="size-3.5" aria-hidden="true" />}
            {t(tiles ? `trainingTemplates.editor.info.dayLetters.${day}` : `trainingTemplates.editor.days.${day}`)}
          </button>
        );
      })}
    </div>
  );
}
