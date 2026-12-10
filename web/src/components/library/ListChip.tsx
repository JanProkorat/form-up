import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  children: ReactNode;
  /** Filled is the default; outline marks a secondary value (an also-worked muscle). */
  emphasis?: 'filled' | 'outline';
  /** Optional leading decoration; hidden from assistive technology. */
  icon?: ReactNode;
  className?: string;
}

/** The one neutral chip of the list columns whose values are filter options. */
export default function ListChip({ children, emphasis = 'filled', icon, className }: Props) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-meta font-semibold text-tag-chip-foreground',
        emphasis === 'filled' ? 'bg-tag-chip' : 'border border-line bg-transparent',
        className,
      )}
    >
      {icon && (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="truncate">{children}</span>
    </span>
  );
}
