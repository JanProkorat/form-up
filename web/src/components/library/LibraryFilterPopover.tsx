import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, SlidersHorizontal } from 'lucide-react';
import { PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { toggleValue } from '@/components/plan-editor/plan-editor-library-filters';

/** Which module colour the count badges wear. */
export type LibraryFilterTone = 'nutrition' | 'training';

const TRIGGER_BADGE: Record<LibraryFilterTone, string> = {
  nutrition: 'bg-nutrition text-on-nutrition',
  training: 'bg-training text-on-training',
};

interface TriggerProps {
  count: number;
  tone?: LibraryFilterTone;
}

/** The filter button next to the search field: dark with a count badge while filters are active. */
export function LibraryFiltersTrigger({ count, tone = 'nutrition' }: TriggerProps) {
  const { t } = useTranslation();
  const active = count > 0;
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={t('planEditor.library.filters')}
        data-active={active}
        className={cn(
          'relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-field border outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
          active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
        )}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {active && (
          <span
            data-testid="library-filter-count"
            className={cn(
              'absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-badge-min items-center justify-center rounded-full px-1 text-caption font-bold',
              TRIGGER_BADGE[tone],
            )}
          >
            {count}
          </span>
        )}
      </button>
    </PopoverTrigger>
  );
}

interface ChipGroupProps<T extends string> {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
}

export function ChipGroup<T extends string>({ label, options, selected, onChange }: ChipGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-label font-bold tracking-label text-muted-foreground uppercase">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(toggleValue(selected, option.value))}
              className={cn(
                'inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-body font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                on ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
              )}
            >
              {on && <Check className="size-3" aria-hidden="true" />}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ShellProps {
  count: number;
  matchCount: number | undefined;
  /** i18n key of the pluralised "N things match" line. */
  matchKey: string;
  onClear: () => void;
  children: ReactNode;
  tone?: LibraryFilterTone;
}

/** The popup body: title with count badge, "Clear all", the filter groups and the live match count. */
export function FiltersShell({ count, matchCount, matchKey, onClear, children, tone = 'nutrition' }: ShellProps) {
  const { t } = useTranslation();
  return (
    <PopoverContent
      align="start"
      aria-label={t('planEditor.library.filtersPanel.title')}
      data-testid="library-filters"
      className="flex max-h-(--radix-popover-content-available-height) w-85 flex-col gap-3.5 overflow-y-auto rounded-xl p-4"
    >
      <div className="flex items-center gap-1.5">
        <span className="text-copy font-bold text-ink">{t('planEditor.library.filtersPanel.title')}</span>
        {count > 0 && (
          <span
            className={cn(
              'inline-flex h-4.5 min-w-badge-min items-center justify-center rounded-full px-1.25 text-caption font-bold',
              TRIGGER_BADGE[tone],
            )}
          >
            {count}
          </span>
        )}
        <button
          type="button"
          data-testid="library-filters-clear"
          onClick={onClear}
          className="ml-auto cursor-pointer rounded text-body font-semibold text-muted-foreground underline outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {t('planEditor.library.filtersPanel.clearAll')}
        </button>
      </div>
      {children}
      <p data-testid="library-filters-match" className="text-body text-muted-foreground">
        <b className="mr-1 text-ink">{matchCount ?? '…'}</b>
        {t(matchKey, { count: matchCount ?? 0 })}
      </p>
    </PopoverContent>
  );
}
