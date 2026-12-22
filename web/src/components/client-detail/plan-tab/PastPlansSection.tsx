import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  title: string;
  countLabel: string;
  isEmpty: boolean;
  emptyHint: string;
  /** The `PastPlanRow`s. */
  children: ReactNode;
  /** Shown under the list. */
  footer?: ReactNode;
  /** `flat`: the smaller sans heading and no shadow, to sit among a tab's other cards. */
  appearance?: 'panel' | 'flat';
}

/** "Past plans" card: a heading with the plan count, then the rows or what will land here. */
export default function PastPlansSection({ title, countLabel, isEmpty, emptyHint, children, footer, appearance = 'panel' }: Props) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex h-full flex-col gap-3 rounded-2xl border border-border bg-card p-5',
        appearance === 'panel' && 'shadow-panel',
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id={headingId}
          className={
            appearance === 'panel' ? 'text-card-title font-bold text-ink' : 'font-sans text-subhead font-semibold text-ink'
          }
        >
          {title}
        </h2>
        <span className="text-body text-muted-foreground">{countLabel}</span>
      </div>

      {isEmpty ? (
        <p className="text-copy text-muted-foreground">{emptyHint}</p>
      ) : (
        <>
          <ul className="divide-y divide-border border-t border-border">{children}</ul>
          {footer}
        </>
      )}
    </section>
  );
}
