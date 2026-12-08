import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { LibraryVisibility } from '@/api/generated';
import { cn } from '@/lib/utils';

/** Pill look shared by the format and library pickers of the New workout drawer and the editor. */
export const PICKER_PILL_CLASS =
  'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-copy font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60';

interface Props {
  value: LibraryVisibility;
  onChange: (value: LibraryVisibility) => void;
  disabled?: boolean;
  /** Id of the label element, so two controls on one page never share it. Defaults to the workout one. */
  labelId?: string;
  /** Translation key prefix: `<prefix>.library` is the label, `<prefix>.visibility.<option>` the pills. */
  copyPrefix?: string;
}

/** "My library / Public" choice for a workout or a session. Ink marks the chosen pill; copy defaults to `workoutsPage.drawer`. */
export default function WorkoutVisibilityControl({
  value,
  onChange,
  disabled = false,
  labelId = 'workout-library-label',
  copyPrefix = 'workoutsPage.drawer',
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-copy font-semibold text-ink">
        {t(`${copyPrefix}.library`)}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {[LibraryVisibility.Private, LibraryVisibility.Public].map((option) => {
          const active = option === value;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(option)}
              className={cn(
                PICKER_PILL_CLASS,
                active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
              )}
            >
              {active && <Check className="size-3.5" aria-hidden="true" />}
              {t(`${copyPrefix}.visibility.${option}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
