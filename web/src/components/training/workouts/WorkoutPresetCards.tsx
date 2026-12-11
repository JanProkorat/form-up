import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { WORKOUT_PRESETS, matchesPreset, type WorkoutPreset, type WorkoutSetup } from '@/components/training/workouts/workoutPresets';
import { cn } from '@/lib/utils';

const S = 'workoutsPage.setup.presets';

interface CardsProps {
  /** The current setup: the card that matches it shows as chosen. */
  setup: WorkoutSetup;
  onPick: (preset: WorkoutPreset) => void;
}

/** "Start from a preset": one card per preset with its name and a one-line description. A preset only fills fields. */
export function WorkoutPresetCards({ setup, onPick }: CardsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <span id="workout-presets-label" className="text-copy font-semibold text-ink">
        {t(`${S}.title`)}
        <span className="font-normal text-muted-foreground"> · {t(`${S}.hint`)}</span>
      </span>
      <div role="group" aria-labelledby="workout-presets-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {WORKOUT_PRESETS.map((preset) => {
          const active = matchesPreset(preset, setup);
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(preset)}
              className={cn(
                'flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border-2 bg-background p-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                active ? 'border-ink' : 'border-line hover:bg-muted',
              )}
            >
              <span className="flex items-center gap-1.5 text-copy font-semibold text-ink">
                <span className="truncate">{t(`${S}.${preset.id}.name`)}</span>
                {active && <Check className="ml-auto size-3.5 shrink-0" aria-hidden="true" />}
              </span>
              <span className="text-meta leading-snug text-muted-foreground">{t(`${S}.${preset.id}.description`)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface MenuProps {
  disabled?: boolean;
  onPick: (preset: WorkoutPreset) => void;
}

/** The editor's "Apply preset" menu: the same presets with their descriptions. */
export function WorkoutPresetMenu({ disabled = false, onPick }: MenuProps) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={disabled}>
          <Sparkles aria-hidden="true" />
          {t(`${S}.apply`)}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {WORKOUT_PRESETS.map((preset) => (
          <DropdownMenuItem key={preset.id} onSelect={() => onPick(preset)} className="flex-col items-start gap-0.5 px-3 py-2">
            <span className="text-copy font-semibold text-ink">{t(`${S}.${preset.id}.name`)}</span>
            <span className="text-meta text-muted-foreground">{t(`${S}.${preset.id}.description`)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
