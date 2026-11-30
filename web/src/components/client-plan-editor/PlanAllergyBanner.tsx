import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import type { EditorDocument } from '@/components/plan-editor/plan-editor-types';
import { planAllergyMatches, type PlanAllergens } from '@/components/client-plan-editor/planAllergyMatches';

interface Props extends PlanAllergens {
  doc: EditorDocument;
  clientFirstName: string;
}

/** Warns the coach that meals in the plan contain allergens the client listed. Renders nothing without a match. */
export default function PlanAllergyBanner({ doc, clientFirstName, ...lookups }: Props) {
  const { t } = useTranslation();
  const matches = planAllergyMatches(doc, lookups);
  if (matches.length === 0) return null;

  const name = clientFirstName.trim();
  const suffix = name
    ? t('clientPlanEditor.info.allergyBanner.suffix', { name })
    : t('clientPlanEditor.info.allergyBanner.suffix_noName');

  return (
    <div
      data-testid="allergen-banner"
      role="status"
      className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2.5 text-meta leading-snug text-marker-text"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        {matches.map(({ allergen, mealCount }) => (
          <p key={allergen}>
            <b>
              {t('clientPlanEditor.info.allergyBanner.count', {
                count: mealCount,
                allergen: t(`clientPlanEditor.info.allergyBanner.allergen.${allergen}`),
              })}
            </b>
            {' — '}
            {suffix}
          </p>
        ))}
      </div>
    </div>
  );
}
