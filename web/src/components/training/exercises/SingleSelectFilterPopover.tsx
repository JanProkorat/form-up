import { useState } from 'react';
import { Check } from 'lucide-react';
import FilterChip from '@/components/library/FilterChip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface SingleSelectOption<TValue extends string> {
  value: TValue;
  label: string;
}

interface Props<TValue extends string> {
  label: string;
  options: SingleSelectOption<TValue>[];
  selected: TValue | null;
  onChange: (value: TValue | null) => void;
}

/** Filter pill that holds at most one value. Picking the selected option again clears it. */
export default function SingleSelectFilterPopover<TValue extends string>({
  label,
  options,
  selected,
  onChange,
}: Props<TValue>) {
  const [open, setOpen] = useState(false);

  function pick(value: TValue) {
    onChange(selected === value ? null : value);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterChip label={label} count={selected === null ? 0 : 1} tone="training" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-2">
        <ul role="radiogroup" aria-label={label} className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
          {options.map((option) => {
            const checked = option.value === selected;
            return (
              <li key={option.value}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => pick(option.value)}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-field px-2.5 py-1.5 text-left text-body text-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                    checked && 'font-semibold',
                  )}
                >
                  {option.label}
                  {checked && <Check className="size-4 text-training" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
