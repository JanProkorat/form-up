import { useMemo } from 'react';
import type { ClientPlanItem } from '@/api/generated';
import SharedPlanTimelineCard, { type TimelineBarTone } from '@/components/client-detail/plan-tab/PlanTimelineCard';
import { nutritionPlans, type PlanDetailState } from '@/components/client-detail/nutrition/nutritionPlanView';

interface Props {
  clientId: string;
  plans: ClientPlanItem[];
  details: Record<string, PlanDetailState>;
  /** The last plan's last day, set once every plan has ended: adds the open gap up to today. */
  openGapAfter?: Date;
}

const BAR_TONE: TimelineBarTone = {
  Active: 'border-nutrition bg-nutrition-soft text-nutrition-ink',
  Draft: 'border-dashed border-nutrition bg-card text-ink',
  Completed: 'border-border bg-card text-ink',
  Archived: 'border-border bg-card text-muted-foreground',
};

/** The client's nutrition plans on a month axis; a bar links to the client plan editor. */
export default function PlanTimelineCard({ clientId, plans, details, openGapAfter }: Props) {
  const own = useMemo(() => nutritionPlans(plans), [plans]);
  return (
    <SharedPlanTimelineCard
      plans={own}
      details={details}
      barTone={BAR_TONE}
      editorHref={(planId) => `/clients/${clientId}/nutrition/plans/${planId}`}
      copyKey="clientDetail.nutrition.timeline"
      openGapAfter={openGapAfter}
    />
  );
}
