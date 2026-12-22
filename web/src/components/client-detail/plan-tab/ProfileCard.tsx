import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const CHIP_CLASS = 'rounded-full border border-border bg-card px-3 py-1 text-body font-medium text-ink';
export const ALERT_CHIP_CLASS = 'rounded-full border border-error bg-card px-3 py-1 text-body font-medium text-error';

export function ProfileSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-bold tracking-label text-muted-foreground uppercase">{label}</h3>
      {children}
    </div>
  );
}

export function ChipList({ items, className = CHIP_CLASS, emptyLabel }: { items: string[]; className?: string; emptyLabel: string }) {
  if (items.length === 0) {
    return <p className="text-body text-muted-foreground">{emptyLabel}</p>;
  }
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item, index) => (
        <li key={`${index}-${item}`} className={className}>
          {item}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  heading: string;
  /** Shown beside the heading. */
  action?: ReactNode;
  children: ReactNode;
  /** `flat`: the smaller sans heading and no shadow, to sit among a tab's other cards. */
  appearance?: 'panel' | 'flat';
}

/** The frame of a tab's client profile card: a heading over labelled chip sections. */
export default function ProfileCard({ heading, action, children, appearance = 'panel' }: Props) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border border-border bg-card p-5',
        appearance === 'panel' && 'shadow-panel',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className={
            appearance === 'panel' ? 'text-body font-semibold text-ink' : 'font-sans text-subhead font-semibold text-ink'
          }
        >
          {heading}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
