import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface ChipOption {
  value: string;
  label: string;
  /** Not pickable here, e.g. a muscle already chosen in the other list. */
  disabled?: boolean;
}

interface Props {
  id?: string;
  /** Accessible name of the trigger; the visible label sits outside this component. */
  ariaLabel: string;
  placeholder: string;
  options: ChipOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  /** How a selected value looks in the trigger. The default is an outlined neutral pill. */
  renderChip?: (option: ChipOption) => ReactNode;
  invalid?: boolean;
  disabled?: boolean;
}

/**
 * A dropdown of checkboxes whose picks show as chips in the trigger. Used for the main and also-worked muscles
 * (with `renderChip` returning a `MuscleChip`) and for the equipment list (neutral pills).
 */
export default function MuscleMultiSelect({
  id,
  ariaLabel,
  placeholder,
  options,
  selected,
  onChange,
  renderChip,
  invalid = false,
  disabled = false,
}: Props) {
  function toggle(value: string) {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  const chosen = options.filter((option) => selected.includes(option.value));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={ariaLabel}
          disabled={disabled}
          data-invalid={invalid ? 'true' : undefined}
          className={cn(
            'flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-field border border-input bg-background px-3 py-1 text-left text-copy text-foreground shadow-none outline-none transition-[color,box-shadow]',
            'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
            invalid && 'border-error ring-3 ring-error/20',
          )}
        >
          {chosen.length > 0 ? (
            <span className="flex min-w-0 flex-wrap gap-1.5">
              {chosen.map((option) =>
                renderChip ? (
                  <span key={option.value}>{renderChip(option)}</span>
                ) : (
                  <span
                    key={option.value}
                    className="inline-flex items-center rounded-full border border-line bg-background px-2.5 py-1 text-meta font-semibold whitespace-nowrap text-ink"
                  >
                    {option.label}
                  </span>
                ),
              )}
            </span>
          ) : (
            <span className="truncate text-faint">{placeholder}</span>
          )}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <ul className="flex max-h-64 flex-col gap-2.5 overflow-y-auto">
          {options.map((option) => (
            <li key={option.value}>
              <label
                className={cn(
                  'flex items-center gap-2 text-body text-foreground',
                  option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                )}
              >
                <Checkbox
                  checked={selected.includes(option.value)}
                  disabled={option.disabled}
                  onCheckedChange={() => toggle(option.value)}
                />
                {option.label}
              </label>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
