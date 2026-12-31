/** The small marks of a client plan: a session's status, a week's published state and today. */
import { Check, Contrast, Lock, X } from 'lucide-react';
import type { SessionStatus } from '@/components/training/plan-editor/trainingLocks';
import { cn } from '@/lib/utils';

const STATUS = {
  done: { icon: Check, className: 'bg-success-soft text-success-ink' },
  partly: { icon: Contrast, className: 'bg-caution-soft text-caution-ink' },
  missed: { icon: X, className: 'bg-error-soft text-error' },
} as const;

interface StatusChipProps {
  status: SessionStatus;
  label: string;
  /** In a session tile: a narrow one drops the icon and lets the label wrap, so it is never cut off. */
  compact?: boolean;
}

export function StatusChip({ status, label, compact = false }: StatusChipProps) {
  const { icon: Icon, className: tone } = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex w-fit max-w-full items-center gap-1 rounded-full px-1.5 text-meta font-semibold',
        compact ? 'mt-1 rounded-md px-0.5 tracking-tight @min-[7rem]:rounded-full @min-[7rem]:px-1.5 @min-[7rem]:tracking-normal' : 'whitespace-nowrap',
        tone,
      )}
    >
      <Icon className={cn('size-3 shrink-0', compact && 'hidden @min-[7rem]:block')} aria-hidden="true" />
      <span className={compact ? 'min-w-0 break-words' : 'truncate'}>{label}</span>
    </span>
  );
}

export const PUBLISHED_CHIP = 'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-success-soft px-2.5 text-meta font-semibold text-success-ink';

/** A week's state in words: a green chip once the client can see it, plain text for a draft. */
export function WeekStateLabel({ published, label }: { published: boolean; label: string }) {
  return <span className={cn('shrink-0', published ? PUBLISHED_CHIP : 'text-meta text-muted-foreground')}>{label}</span>;
}

export function DarkPill({ children }: { children: string }) {
  return <span className="w-fit shrink-0 whitespace-nowrap rounded-full bg-ink px-2 text-meta font-semibold text-primary-foreground">{children}</span>;
}

/** The round mark beside a locked session's title: its status, or a lock when there is none. */
export function StatusBadge({ status }: { status: SessionStatus | undefined }) {
  const { icon: Icon, className } = status ? STATUS[status] : { icon: Lock, className: 'bg-muted text-muted-foreground' };
  return (
    <span aria-hidden="true" data-testid="popup-status" data-status={status ?? 'locked'} className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', className)}>
      <Icon className="size-4.5" />
    </span>
  );
}
