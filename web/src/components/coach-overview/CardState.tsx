import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** The panel every overview block sits in. */
export const PANEL = 'rounded-2xl border border-line bg-card shadow-panel';

/** Placeholder bars while a block loads. */
export function CardLoading({ rows = 2 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 p-4.5" aria-hidden="true" data-testid="overview-loading">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-10 rounded-xl" />
      ))}
    </div>
  );
}

/** A block's own load failure with a retry; never replaces the page. */
export function CardError({ message, onRetry, bordered = true }: { message: string; onRetry: () => void; bordered?: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-3 px-5 py-8 text-center ${bordered ? 'border-t border-line' : ''}`}
    >
      <p className="text-body text-muted-foreground">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {t('coachOverview.retry')}
      </Button>
    </div>
  );
}

/** Heading row of a block. */
export function CardHeading({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2.5">
      <h2 id={id} className="font-display text-card-title font-semibold text-ink">
        {title}
      </h2>
      {children}
    </div>
  );
}
