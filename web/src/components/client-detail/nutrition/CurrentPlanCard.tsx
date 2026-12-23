import { useTranslation } from 'react-i18next';
import { Utensils } from 'lucide-react';
import type { ClientPlanItem } from '@/api/generated';
import SharedCurrentPlanCard, { type CurrentPlanTone } from '@/components/client-detail/plan-tab/CurrentPlanCard';
import {
  buildWeekStrip,
  formatShortDate,
  parseCalendarDate,
  todayCalendarDate,
  type PlanDetailState,
} from '@/components/client-detail/nutrition/nutritionPlanView';

interface Props {
  clientId: string;
  plan: ClientPlanItem;
  detail: PlanDetailState;
  onRetry: () => void;
}

const TONE: CurrentPlanTone = {
  iconBox: 'bg-nutrition-soft',
  icon: 'text-nutrition-ink',
  segment: { done: 'bg-nutrition', current: 'bg-error', upcoming: 'bg-nutrition-soft', draft: 'bg-muted' },
  eyebrow: { dot: 'bg-nutrition', text: 'text-nutrition-ink' },
};

/** "Current meal plan" card; "Open editor" links to the client plan editor. */
export default function CurrentPlanCard({ clientId, plan, detail, onRetry }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const planDetail = detail.plan;

  const strip = planDetail ? buildWeekStrip(planDetail, todayCalendarDate()) : undefined;
  const startDate = parseCalendarDate(planDetail?.startDate ?? plan.periodStart);
  const dailyKcal = planDetail?.globalSettings?.dailyKcal;

  const summarySegments: string[] = [];
  if (strip && planDetail) {
    if (!strip.isScheduled) {
      summarySegments.push(t('clientDetail.nutrition.current.notScheduled'));
    } else if (strip.currentWeek !== undefined) {
      summarySegments.push(
        t('clientDetail.nutrition.current.weekOf', { week: strip.currentWeek, total: strip.weekCount }),
      );
    } else if (startDate) {
      summarySegments.push(t('clientDetail.nutrition.current.starts', { date: formatShortDate(startDate, locale) }));
    }
    if (dailyKcal) {
      summarySegments.push(t('clientDetail.nutrition.current.kcalPerDay', { kcal: dailyKcal.toLocaleString(locale) }));
    }
    if (plan.sourceTemplateId) {
      summarySegments.push(t('clientDetail.nutrition.current.madeFromTemplate'));
    }
    if (strip.isScheduled && strip.currentWeek !== undefined && startDate) {
      summarySegments.push(t('clientDetail.nutrition.current.started', { date: formatShortDate(startDate, locale) }));
    }
  }

  return (
    <SharedCurrentPlanCard
      name={plan.name}
      label={t('clientDetail.nutrition.current.label')}
      summary={summarySegments.join(' · ')}
      editorHref={plan.planId ? `/clients/${clientId}/nutrition/plans/${plan.planId}` : undefined}
      icon={Utensils}
      tone={TONE}
      copyKey="clientDetail.nutrition.current"
      strip={strip}
      isPending={detail.isPending}
      isError={detail.isError}
      onRetry={onRetry}
    />
  );
}
