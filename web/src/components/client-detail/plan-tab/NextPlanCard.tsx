import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, LayoutTemplate, Plus, Repeat, type LucideIcon } from 'lucide-react';
import OutsidePlanPaywall from '@/components/client-detail/OutsidePlanPaywall';
import { formatDayMonth } from '@/components/client-detail/plan-tab/planView';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface NextPlanTone {
  iconBox: string;
  icon: string;
}

function Way({
  icon: Icon,
  title,
  body,
  emphasisTone,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  /** Set on the emphasised way: ink border and the area colour on its icon. */
  emphasisTone?: NextPlanTone;
  disabled: boolean;
  onClick: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <button
      type="button"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-w-0 items-center gap-3 rounded-xl bg-card text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        emphasisTone ? 'border-2 border-ink p-3.25' : 'border border-border p-3.5',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9.5 shrink-0 items-center justify-center rounded-lg',
          emphasisTone?.iconBox ?? 'bg-muted',
        )}
      >
        <Icon className={cn('size-4.5', emphasisTone?.icon ?? 'text-ink')} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span id={titleId} className="text-copy font-bold text-ink">
          {title}
        </span>
        <span id={bodyId} className="text-body text-muted-foreground">
          {body}
        </span>
      </span>
    </button>
  );
}

interface Props {
  icon: LucideIcon;
  tone: NextPlanTone;
  /** Translation key of the card's copy block. */
  copyKey: string;
  firstName: string;
  /** The ended plan; `end` stays undefined while unknown. */
  lastPlan: { name?: string; end?: Date; isPending: boolean };
  /** A client outside the coach's plan cannot get a new plan: a paywall replaces the four ways. */
  outsidePlan: boolean;
  /** Set while one of the ways is running. */
  disabled: boolean;
  /** Continue also needs to know which plan to copy. */
  continueDisabled: boolean;
  onContinue: () => void;
  onTemplate: () => void;
  onCopy: () => void;
  onScratch: () => void;
  /** The tab's dialogs. */
  children?: ReactNode;
}

/** "Time for the next plan": which plan ended, and the four ways to start the next one. */
export default function NextPlanCard({
  icon: Icon,
  tone,
  copyKey,
  firstName,
  lastPlan,
  outsidePlan,
  disabled,
  continueDisabled,
  onContinue,
  onTemplate,
  onCopy,
  onScratch,
  children,
}: Props) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  // React escapes the text itself; i18next must not escape the plan name a second time.
  const values = { plan: lastPlan.name, name: firstName, interpolation: { escapeValue: false } };

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex items-center gap-4">
        <div className={cn('flex size-14 shrink-0 items-center justify-center rounded-xl', tone.iconBox)}>
          <Icon className={cn('size-6', tone.icon)} aria-hidden="true" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={headingId} className="text-stat font-bold text-ink">
            {t(`${copyKey}.heading`)}
          </h2>
          {lastPlan.isPending ? (
            <Skeleton className="h-4 w-80 max-w-full" />
          ) : (
            <p className="text-copy break-words text-ink-2">
              {lastPlan.end
                ? t(`${copyKey}.body`, { ...values, date: formatDayMonth(lastPlan.end, i18n.language) })
                : t(`${copyKey}.bodyUndated`, values)}
            </p>
          )}
        </div>
      </div>

      {outsidePlan ? (
        <OutsidePlanPaywall firstName={firstName} />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr_1fr]">
          <Way
            icon={Repeat}
            title={t(`${copyKey}.continue.title`)}
            body={t(`${copyKey}.continue.body`)}
            emphasisTone={tone}
            disabled={disabled || continueDisabled}
            onClick={onContinue}
          />
          <Way
            icon={LayoutTemplate}
            title={t(`${copyKey}.template.title`)}
            body={t(`${copyKey}.template.body`)}
            disabled={disabled}
            onClick={onTemplate}
          />
          <Way
            icon={Copy}
            title={t(`${copyKey}.client.title`)}
            body={t(`${copyKey}.client.body`)}
            disabled={disabled}
            onClick={onCopy}
          />
          <Way
            icon={Plus}
            title={t(`${copyKey}.scratch.title`)}
            body={t(`${copyKey}.scratch.body`)}
            disabled={disabled}
            onClick={onScratch}
          />
        </div>
      )}
      {children}
    </section>
  );
}
