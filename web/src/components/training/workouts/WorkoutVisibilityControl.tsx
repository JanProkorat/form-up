import { useTranslation } from 'react-i18next';
import { LibraryVisibility } from '@/api/generated';
import { cn } from '@/lib/utils';

/** Pill look shared by the format and library pickers of the New workout drawer and the editor. */
export const PICKER_PILL_CLASS =
  'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-copy font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60';

interface Props {
  value: LibraryVisibility;
  onChange: (value: LibraryVisibility) => void;
  disabled?: boolean;
}

/** "My library / Public" choice for a workout. Ink marks the chosen pill; the copy lives under `workoutsPage.drawer`. */
export default function WorkoutVisibilityControl({ value, onChange, disabled = false }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <span id="workout-library-label" className="text-copy font-semibold text-ink">
        {t('workoutsPage.drawer.library')}
      </span>
      <div role="group" aria-labelledby="workout-library-label" className="flex flex-wrap gap-2">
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
              {t(`workoutsPage.drawer.visibility.${option}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
