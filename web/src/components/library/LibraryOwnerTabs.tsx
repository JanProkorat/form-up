import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export interface LibraryOwnerTab<TTab extends string> {
  tab: TTab;
  labelKey: string;
}

interface Props<TTab extends string> {
  tabs: readonly LibraryOwnerTab<TTab>[];
  value: TTab;
  onChange: (value: TTab) => void;
  /** The count shown after each tab's label; a tab without one shows its label alone. */
  counts: Record<TTab, number | undefined>;
  /** Translation key of the group's accessible name. */
  groupLabelKey: string;
}

/** The All / My library / Public segmented control of a library page. Ink on the card marks the active tab. */
export default function LibraryOwnerTabs<TTab extends string>({ tabs, value, onChange, counts, groupLabelKey }: Props<TTab>) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t(groupLabelKey)} className="inline-flex gap-0.5 rounded-lg bg-line p-0.75">
      {tabs.map(({ tab, labelKey }) => {
        const count = counts[tab];
        const label = count === undefined ? t(labelKey) : `${t(labelKey)} · ${count}`;
        const active = value === tab;
        return (
          <button
            key={tab}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab)}
            className={cn(
              'h-7.5 cursor-pointer rounded-md px-3 text-body outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              active ? 'bg-card font-semibold text-ink' : 'font-medium text-muted-foreground hover:text-ink',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
