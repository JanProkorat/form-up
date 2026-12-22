import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Copy, Plus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import OutsidePlanPaywall from '@/components/client-detail/OutsidePlanPaywall';
import { cn } from '@/lib/utils';

const SCROLL_STEP_PX = 320;

export interface TemplateMatchLine {
  /** `match` fits the client, `near` is close; a line that does neither is left out. */
  level: 'match' | 'near';
  text: string;
}

export interface TemplateCard {
  id: string;
  name: string | undefined;
  description: string | undefined;
  facts: string;
  recommended: boolean;
  matches: TemplateMatchLine[];
}

export interface EmptyStateTone {
  iconBox: string;
  icon: string;
  near: string;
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
  const rowRef = useRef<HTMLDivElement>(null);
  const eyebrow = tone.eyebrow;

  function scrollBy(direction: -1 | 1) {
    rowRef.current?.scrollBy({ left: direction * SCROLL_STEP_PX, behavior: 'smooth' });
  }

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
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption font-semibold uppercase tracking-wider text-muted-foreground">{matchedLine}</p>
            {templates.length > 0 && (
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="rounded-full"
                  aria-label={t(`${copyKey}.scrollPrevious`)}
                  onClick={() => scrollBy(-1)}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="rounded-full"
                  aria-label={t(`${copyKey}.scrollNext`)}
                  onClick={() => scrollBy(1)}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          {isPending && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          )}

          {isError && (
            <div className="flex items-center gap-3">
              <p className="text-caption text-muted-foreground">{t(`${copyKey}.templatesError`)}</p>
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                {t('clients.retry')}
              </Button>
            </div>
          )}

          {!isPending && !isError && templates.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-4 text-copy text-muted-foreground">
              {t(`${copyKey}.noTemplates`)}
            </p>
          )}

          {!isPending && !isError && templates.length > 0 && (
            <div
              ref={rowRef}
              role="radiogroup"
              aria-label={t(`${copyKey}.templatesLabel`)}
              data-testid="template-row"
              className="-mx-1 -my-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-2 scroll-px-1"
            >
              {templates.map((template) => {
                const isSelected = selected?.id === template.id;
                return (
                  <button
                    key={template.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelect(template.id)}
                    className={cn(
                      'flex w-72 shrink-0 snap-start flex-col gap-2 rounded-2xl border bg-card p-4 text-left shadow-panel outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:w-80',
                      isSelected ? 'border-2 border-nutrition' : 'border-border hover:bg-muted',
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn('flex size-9 items-center justify-center rounded-lg', tone.iconBox)}>
                        <Icon className={cn('size-4', tone.icon)} aria-hidden="true" />
                      </span>
                      {template.recommended && (
                        <span
                          data-testid="template-recommended"
                          className="rounded-md bg-nutrition-soft px-2 py-1 text-caption font-bold uppercase tracking-wider text-nutrition-ink"
                        >
                          {t(`${copyKey}.recommended`)}
                        </span>
                      )}
                    </span>
                    <span className="text-subhead font-bold text-ink">{template.name}</span>
                    <span className="line-clamp-2 min-h-8 text-body text-muted-foreground">{template.description}</span>
                    <span className="text-body font-semibold text-ink">{template.facts}</span>
                    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-2">
                      {template.matches.map((match) => (
                        <li key={match.text} className="flex items-center gap-1 text-body text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={cn('font-bold', match.level === 'match' ? 'text-nutrition-ink' : tone.near)}
                          >
                            {match.level === 'match' ? <Check className="size-3.5" /> : '~'}
                          </span>
                          {match.text}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          )}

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
