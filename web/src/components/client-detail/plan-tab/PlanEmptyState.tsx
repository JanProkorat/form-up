import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, Copy, Plus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import OutsidePlanPaywall from '@/components/client-detail/OutsidePlanPaywall';
import TemplatePicker, {
  type TemplateCard,
  type TemplatePickerTone,
} from '@/components/client-detail/plan-tab/TemplatePicker';
import { cn } from '@/lib/utils';

export type { TemplateCard, TemplateMatchLine } from '@/components/client-detail/plan-tab/TemplatePicker';

export interface EmptyStateTone extends TemplatePickerTone {
  /** Shows the card label above the heading; without it the label only names the section. */
  eyebrow?: { dot: string; text: string };
}

interface Props {
  firstName: string;
  icon: LucideIcon;
  tone: EmptyStateTone;
  /** Translation key of the card's copy block. */
  copyKey: string;
  label: string;
  /** A client outside the coach's plan cannot get a new plan: a paywall replaces the templates. */
  outsidePlan: boolean;
  matchedLine: string;
  templates: TemplateCard[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  selected: TemplateCard | undefined;
  onSelect: (id: string) => void;
  onUse: (id: string) => void;
  useDisabled: boolean;
  onCopy: () => void;
  copyDisabled: boolean;
  onBlank: () => void;
  blankDisabled: boolean;
  browseHref: string;
  /** The tab's dialogs. */
  children?: ReactNode;
}

/**
 * A tab with neither an Active plan nor a Draft: a hero card with a scrolling row of templates (those fitting the
 * client first) and the ways to start.
 */
export default function PlanEmptyState({
  firstName,
  icon: Icon,
  tone,
  copyKey,
  label,
  outsidePlan,
  matchedLine,
  templates,
  isPending,
  isError,
  onRetry,
  selected,
  onSelect,
  onUse,
  useDisabled,
  onCopy,
  copyDisabled,
  onBlank,
  blankDisabled,
  browseHref,
  children,
}: Props) {
  const { t } = useTranslation();
  const headingId = useId();
  const eyebrow = tone.eyebrow;

  return (
    <section
      aria-labelledby={eyebrow ? headingId : undefined}
      aria-label={eyebrow ? undefined : label}
      className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-panel"
    >
      <div className="flex items-start gap-4">
        <div className={cn('flex size-14 shrink-0 items-center justify-center rounded-xl', tone.iconBox)}>
          <Icon className={cn('size-6', tone.icon)} aria-hidden="true" />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          {eyebrow && (
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', eyebrow.dot)} />
              <span className={cn('text-caption font-semibold uppercase tracking-wider', eyebrow.text)}>{label}</span>
            </div>
          )}
          <h2 id={headingId} className="text-stat font-bold text-ink">
            {t(`${copyKey}.heading`, { name: firstName })}
          </h2>
          {!outsidePlan && (
            <p className="max-w-xl text-copy text-muted-foreground">{t(`${copyKey}.body`, { name: firstName })}</p>
          )}
        </div>
      </div>

      {outsidePlan ? (
        <OutsidePlanPaywall firstName={firstName} />
      ) : (
        <>
          <TemplatePicker
            icon={Icon}
            tone={tone}
            copyKey={copyKey}
            matchedLine={matchedLine}
            templates={templates}
            isPending={isPending}
            isError={isError}
            onRetry={onRetry}
            selected={selected}
            onSelect={onSelect}
          />

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
            {selected && (
              <Button
                type="button"
                size="lg"
                className="gap-2"
                disabled={useDisabled}
                onClick={() => onUse(selected.id)}
              >
                <Check className="size-4" aria-hidden="true" />
                {t(`${copyKey}.use`, { name: selected.name })}
              </Button>
            )}
            <Button type="button" variant="outline" size="lg" className="gap-2" disabled={copyDisabled} onClick={onCopy}>
              <Copy className="size-4" aria-hidden="true" />
              {t(`${copyKey}.copyFromClient`)}
            </Button>
            <Button type="button" variant="ghost" size="lg" className="gap-2" disabled={blankDisabled} onClick={onBlank}>
              <Plus className="size-4" aria-hidden="true" />
              {t(`${copyKey}.startBlank`)}
            </Button>
            <Link
              to={browseHref}
              className="ml-auto text-body font-semibold text-ink underline underline-offset-4 hover:no-underline"
            >
              {t(`${copyKey}.browseAll`)}
            </Link>
          </div>
          {children}
        </>
      )}
    </section>
  );
}
