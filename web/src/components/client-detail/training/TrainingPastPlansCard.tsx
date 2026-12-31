import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { BookOpen, CalendarRange, Plus, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { ClientPlanItem, GetTrainingPlanResponse } from '@/api/generated';
import PastPlanRow from '@/components/client-detail/plan-tab/PastPlanRow';
import PastPlansSection from '@/components/client-detail/plan-tab/PastPlansSection';
import { diffDays, formatShortDate, parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import SaveTrainingAsTemplateDialog from '@/components/client-detail/training/SaveTrainingAsTemplateDialog';
import { pastPlanEnd, sessionsDonePercent } from '@/components/client-detail/training/pastPlanModel';
import { trainingPlanDetailQuery } from '@/components/client-detail/training/trainingPlanView';
import { Button } from '@/components/ui/button';
import { useCopyTrainingPlan } from '@/hooks/useCopyTrainingPlan';

/** Each row needs its plan's detail, so only this many are loaded until the coach asks for all. */
const ROWS_SHOWN = 5;

interface Props {
  clientId: string;
  clientFirstName: string;
  /** Completed and Archived training plans, newest first. */
  plans: ClientPlanItem[];
}

/** Dates, length and share of sessions done; the figures wait for the detail and never hold up the row. */
function rowFigures(plan: ClientPlanItem, detail: GetTrainingPlanResponse | undefined) {
  const start = parseCalendarDate(detail?.startDate ?? plan.periodStart);
  const end = detail ? pastPlanEnd(detail, plan.status) : parseCalendarDate(plan.periodEnd);
  // A plan can be finished before it starts; then there is no range and no length.
  const endedBeforeStart = Boolean(start && end && end < start);
  return {
    start,
    end,
    endedBeforeStart,
    weeks: start && end && !endedBeforeStart ? Math.max(1, Math.ceil((diffDays(end, start) + 1) / 7)) : undefined,
    percent: detail ? sessionsDonePercent(detail, plan.status) : undefined,
  };
}

/** Finished training plans with how many of their sessions the client did, and a row menu to reuse one. */
export default function TrainingPastPlansCard({ clientId, clientFirstName, plans }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const [templateSource, setTemplateSource] = useState<{ planId: string; name: string } | undefined>();
  const [paywallOpen, setPaywallOpen] = useState(false);
  const duplicate = useCopyTrainingPlan(clientId, { onOverPlanLimit: () => setPaywallOpen(true) });

  const shown = showAll ? plans : plans.slice(0, ROWS_SHOWN);
  const details = useQueries({ queries: shown.map((plan) => trainingPlanDetailQuery(plan.planId ?? '')) });

  return (
    <>
      <PastPlansSection
        appearance="flat"
        title={t('clientDetail.training.past.heading')}
        countLabel={
          plans.length === 0
            ? t('clientDetail.training.past.none')
            : t('clientDetail.training.past.count', { count: plans.length })
        }
        isEmpty={plans.length === 0}
        emptyHint={t('clientDetail.training.past.emptyHint', { name: clientFirstName })}
        footer={
          plans.length > shown.length && (
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setShowAll(true)}>
              {t('clientDetail.training.past.showAll', { total: plans.length })}
            </Button>
          )
        }
      >
        {shown.map((plan, index) => {
          const { start, end, endedBeforeStart, weeks, percent } = rowFigures(plan, details[index]?.data);
          const dates =
            start && end
              ? endedBeforeStart
                ? t('clientDetail.training.past.finishedBeforeStart', { date: formatShortDate(end, locale) })
                : `${formatShortDate(start, locale)} – ${formatShortDate(end, locale)}`
              : undefined;
          const planId = plan.planId ?? '';
          return (
            <PastPlanRow
              key={planId}
              name={plan.name}
              detail={
                [dates, weeks ? t('clientDetail.training.past.weeks', { count: weeks }) : undefined]
                  .filter(Boolean)
                  .join(' · ') || '—'
              }
              icon={CalendarRange}
              tone={{ iconBox: 'bg-training-soft', icon: 'text-training-ink' }}
              menuLabel={t('clientDetail.training.past.rowMenu', { name: plan.name })}
              menuVariant="outline"
              actions={[
                {
                  label: t('clientDetail.training.past.open'),
                  icon: BookOpen,
                  onSelect: () => navigate(`/clients/${clientId}/training/${planId}`),
                },
                {
                  label: t('clientDetail.training.past.duplicate', { name: clientFirstName }),
                  icon: Repeat,
                  disabled: duplicate.isPending,
                  onSelect: () => duplicate.mutate(planId),
                },
                {
                  label: t('clientDetail.training.past.saveAsTemplate'),
                  icon: Plus,
                  onSelect: () => setTemplateSource({ planId, name: plan.name ?? '' }),
                },
              ]}
            >
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                {percent === undefined ? (
                  // While the detail loads there is nothing to say yet.
                  <span className="text-body text-muted-foreground">{details[index]?.data ? t('clientDetail.training.past.noSessionsDone') : '—'}</span>
                ) : (
                  <>
                    <span className="text-copy font-semibold text-ink">{t('clientDetail.training.past.percent', { value: percent })}</span>
                    <span className="text-body text-muted-foreground">{t('clientDetail.training.past.sessionsDone')}</span>
                  </>
                )}
              </div>
            </PastPlanRow>
          );
        })}
      </PastPlansSection>

      <SaveTrainingAsTemplateDialog
        clientId={clientId}
        plan={templateSource}
        onClose={() => setTemplateSource(undefined)}
      />
      <OutsidePlanPaywallDialog open={paywallOpen} onOpenChange={setPaywallOpen} firstName={clientFirstName} />
    </>
  );
}
