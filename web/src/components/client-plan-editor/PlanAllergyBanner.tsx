import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, TriangleAlert, X } from 'lucide-react';
import type { MealHighlightControl } from '@/components/plan-editor/MealHighlightContext';
import type { EditorDocument } from '@/components/plan-editor/plan-editor-types';
import { planAllergyMatches, type PlanAllergens } from '@/components/client-plan-editor/planAllergyMatches';

interface Props extends PlanAllergens {
  doc: EditorDocument;
  clientFirstName: string;
  /** From the editor; without it the lines carry no "Show them" action. */
  highlight?: MealHighlightControl;
}

type FocusTarget = 'show' | 'next' | 'hide';

const ICON_BUTTON_CLASS =
  'flex size-6 cursor-pointer items-center justify-center rounded-xs outline-none hover:bg-card/60 focus-visible:ring-3 focus-visible:ring-ring/50';

/** Warns the coach that meals in the plan contain allergens the client listed. Renders nothing without a match. */
export default function PlanAllergyBanner({ doc, clientFirstName, highlight, ...lookups }: Props) {
  const { t } = useTranslation();
  const baseId = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const pendingFocus = useRef<{ key: string; target: FocusTarget } | null>(null);
  const matches = planAllergyMatches(doc, lookups);

  // Focus moves once the control it points at has rendered: "Show them" unmounts, so focus must not fall to the page.
  useEffect(() => {
    const pending = pendingFocus.current;
    const element = pending ? buttons.current.get(`${pending.key}:${pending.target}`) : null;
    if (pending && element) {
      pendingFocus.current = null;
      element.focus();
    }
  });

  if (matches.length === 0) return null;

  const name = clientFirstName.trim();
  const suffix = name
    ? t('clientPlanEditor.info.allergyBanner.suffix', { name })
    : t('clientPlanEditor.info.allergyBanner.suffix_noName');

  const announcement =
    highlight?.activeMeal && highlight.activeIndex >= 0
      ? t('clientPlanEditor.info.allergyBanner.announcement', {
          current: highlight.activeIndex + 1,
          total: highlight.total,
          where: t('clientPlanEditor.info.allergyBanner.where', {
            day: highlight.activeMeal.day,
            meal: highlight.activeMeal.meal,
            week: highlight.activeMeal.weekNumber,
          }),
        })
      : '';

  const register = (key: string, target: FocusTarget) => (element: HTMLButtonElement | null) => {
    buttons.current.set(`${key}:${target}`, element);
  };

  return (
    <div
      data-testid="allergen-banner"
      className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2.5 text-meta leading-snug text-marker-text-on-soft"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-1">
        {matches.map(({ allergen, mealCount }) => {
          const allergenName = t(`clientPlanEditor.info.allergyBanner.allergen.${allergen}`);
          const lineId = `${baseId}-${allergen}`;
          const active = highlight?.activeKey === allergen;
          const stepper = active && highlight;
          return (
            <div key={allergen} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <p id={lineId}>
                <b>{t('clientPlanEditor.info.allergyBanner.count', { count: mealCount, allergen: allergenName })}</b>
                {' — '}
                {suffix}
              </p>
              {highlight && !stepper && (
                <button
                  type="button"
                  ref={register(allergen, 'show')}
                  aria-describedby={lineId}
                  onClick={() => {
                    pendingFocus.current = { key: allergen, target: mealCount > 1 ? 'next' : 'hide' };
                    highlight.show(allergen);
                  }}
                  className="cursor-pointer rounded-xs font-semibold text-marker-text-on-soft underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {t('clientPlanEditor.info.allergyBanner.show')}
                </button>
              )}
              {stepper && (
                <div
                  data-testid="allergen-stepper"
                  className="flex items-center gap-0.5"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.stopPropagation();
                      pendingFocus.current = { key: allergen, target: 'show' };
                      highlight.hide();
                    }
                  }}
                >
                  {highlight.total > 1 && (
                    <button
                      type="button"
                      aria-label={t('clientPlanEditor.info.allergyBanner.previous', { allergen: allergenName })}
                      onClick={() => highlight.step(-1)}
                      className={ICON_BUTTON_CLASS}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                  )}
                  <span className="px-1 font-semibold tabular-nums">
                    {t('clientPlanEditor.info.allergyBanner.position', {
                      current: highlight.activeIndex + 1,
                      total: highlight.total,
                    })}
                  </span>
                  {highlight.total > 1 && (
                    <button
                      type="button"
                      ref={register(allergen, 'next')}
                      aria-label={t('clientPlanEditor.info.allergyBanner.next', { allergen: allergenName })}
                      onClick={() => highlight.step(1)}
                      className={ICON_BUTTON_CLASS}
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    ref={register(allergen, 'hide')}
                    aria-label={t('clientPlanEditor.info.allergyBanner.hide', { allergen: allergenName })}
                    onClick={() => {
                      pendingFocus.current = { key: allergen, target: 'show' };
                      highlight.hide();
                    }}
                    className={ICON_BUTTON_CLASS}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div aria-live="polite" data-testid="allergen-live" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
