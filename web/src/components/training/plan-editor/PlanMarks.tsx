/** The small marks of a client plan: a session's status, a week's published state and today. */
import { useTranslation } from 'react-i18next';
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

/** Filled for published, hollow for draft; the label carries the state for those who can't see it. */
export function WeekStatusDot({ published, label }: { published: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn('size-2 shrink-0 rounded-full', published ? 'bg-success' : 'border-2 border-training')}
    />
  );
}

export function DarkPill({ children }: { children: string }) {
  return <span className="w-fit rounded-full bg-ink px-2 text-meta font-semibold text-primary-foreground">{children}</span>;
}

/** The legend's square per status, in the tile's own tint. */
const SWATCH = {
  done: 'border-success/25 bg-success-soft',
  partly: 'border-caution-ink/30 bg-caution-soft',
  missed: 'border-line bg-muted',
} as const;

interface LegendProps {
  published: number;
  /** Left out when undefined. */
  draft: number | undefined;
  sessions: boolean;
}

/** What the marks above the grid mean; the session marks show once something is locked. */
export function PlanLegend({ published, draft, sessions }: LegendProps) {
  const { t } = useTranslation();
  return (
    <div data-testid="plan-legend" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-meta text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-success" />
        {t('clientTrainingEditor.legend.published', { count: published })}
      </span>
      {draft !== undefined && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full border-2 border-training" />
          {t('clientTrainingEditor.legend.draft', { count: draft })}
        </span>
      )}
      {sessions && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 border-l border-line pl-4">
          {(['done', 'partly', 'missed'] as const).map((status) => (
            <span key={status} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-2.5 rounded-xs border', SWATCH[status])} />
              {t(`clientTrainingEditor.status.${status}`)}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <Lock className="size-3" aria-hidden="true" />
            {t('clientTrainingEditor.status.locked')}
          </span>
        </span>
      )}
    </div>
  );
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
