import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import FilterChip from '@/components/library/FilterChip';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface FilterDropdownOption<TValue extends string | number> {
  value: TValue;
  label: string;
  /** Rendered between the checkbox and the label, e.g. a colour dot. */
  leading?: ReactNode;
  /** Rendered after the label, outside the clickable label, e.g. an edit button. */
  trailing?: ReactNode;
}

interface Props<TValue extends string | number> {
  label: string;
  options: FilterDropdownOption<TValue>[];
  selected: TValue[];
  onChange: (values: TValue[]) => void;
  /** Module colour of the active chip; training tags and other list filters stay on the area colour. */
  tone?: 'nutrition' | 'training';
  /** Shows a loading line instead of the options. */
  isPending?: boolean;
  /** Shown when there are no options. */
  emptyLabel?: string;
  /** Most values that can be selected at once; unchecked options are disabled at the limit. */
  max?: number;
  /** Hint shown at the limit. */
  maxLabel?: string;
  /** Rendered under the list, e.g. a "+ Create" button. Hidden while loading. */
  footer?: ReactNode;
  /** Pass both to control the popover. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Ref of the trigger chip, e.g. to return focus to it after a dialog closes. */
  triggerRef?: Ref<HTMLButtonElement>;
  contentClassName?: string;
}

/**
 * The one multi-select filter pill of the list pages: a chip with a count that opens a checkbox list.
 * Whether several values AND or OR together is decided by the backend (or the page), not here.
 */
export default function FilterDropdown<TValue extends string | number>({
  label,
  options,
  selected,
  onChange,
  tone,
  isPending = false,
  emptyLabel,
  max,
  maxLabel,
  footer,
  open,
  onOpenChange,
  triggerRef,
  contentClassName,
}: Props<TValue>) {
  const { t } = useTranslation();
  const atLimit = max !== undefined && selected.length >= max;

  function toggle(value: TValue) {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <FilterChip ref={triggerRef} label={label} count={selected.length} tone={tone} />
      </PopoverTrigger>
      <PopoverContent align="start" className={cn('w-64', contentClassName)}>
        {isPending ? (
          <p className="text-body text-muted-foreground">{t('common.loading')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {options.length === 0 ? (
              emptyLabel && <p className="text-body text-muted-foreground">{emptyLabel}</p>
            ) : (
              <ul className="flex max-h-64 flex-col gap-2.5 overflow-y-auto">
                {options.map((option) => {
                  const checked = selected.includes(option.value);
                  return (
                    <li key={option.value} className="flex items-center gap-2">
                      <label className="flex flex-1 cursor-pointer items-center gap-2 text-body text-foreground">
                        <Checkbox
                          checked={checked}
                          disabled={!checked && atLimit}
                          onCheckedChange={() => toggle(option.value)}
                        />
                        {option.leading}
                        {option.label}
                      </label>
                      {option.trailing}
                    </li>
                  );
                })}
              </ul>
            )}
            {atLimit && maxLabel && <p className="text-meta text-muted-foreground">{maxLabel}</p>}
            {footer}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
