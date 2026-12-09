import { StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { FullPlanWeek, GetFullPlanResponse } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { ScreenBar } from '@/components/nutrition/plan/ScreenBar';
import { localToday, parsePlanIdParam, weekPhase } from '@/components/nutrition/plan/model';
import { PlanHero } from '@/components/nutrition/plans/PlanHero';
import { PlanTimeline } from '@/components/nutrition/plans/PlanTimeline';
import { Screen } from '@/components/Screen';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useFullNutritionPlan } from '@/hooks/useFullNutritionPlan';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** One nutrition plan: its card and week timeline. `planId` opens a specific plan; without it, the running one. */
export default function NutritionPlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ planId?: string }>();
  const planParam = parsePlanIdParam(params.planId);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (planParam.kind === 'invalid') {
    return (
      <PlanState
        kind="empty"
        title={t('nutritionPlan.empty.title')}
        body={t('nutritionPlan.empty.body')}
        screenTitle={t('nutritionPlan.title')}
        onBack={goBack}
      />
    );
  }
  return <PlanLoader planId={planParam.kind === 'valid' ? planParam.planId : undefined} onBack={goBack} />;
}

function PlanLoader({ planId, onBack }: { planId: string | undefined; onBack: () => void }) {
  const { t } = useTranslation();
  const plan = useFullNutritionPlan(planId);
  const screenTitle = t('nutritionPlan.title');

  if (plan.isPending) {
    return <PlanState kind="pending" screenTitle={screenTitle} onBack={onBack} />;
  }
  if (isOfflineEmpty(plan)) {
    return <PlanState kind="offline" screenTitle={screenTitle} onBack={onBack} />;
  }
  if (showsError(plan) || !plan.data) {
    const missing = getErrorStatus(plan.error) === 404;
    return (
      <PlanState
        kind={missing ? 'empty' : 'error'}
        title={missing ? t('nutritionPlan.empty.title') : t('nutritionPlan.error.title')}
        body={missing ? t('nutritionPlan.empty.body') : t('nutritionPlan.error.body')}
        screenTitle={screenTitle}
        onBack={onBack}
        onRetry={() => void plan.refetch()}
      />
    );
  }
  return <PlanContent plan={plan.data} planId={planId} onBack={onBack} />;
}

type PlanContentProps = {
  plan: GetFullPlanResponse;
  /** The `planId` route param when the plan was opened by id; carried on to the week screen. */
  planId: string | undefined;
  onBack: () => void;
};

function PlanContent({ plan, planId, onBack }: PlanContentProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const collaborations = useCollaborations();

  const weeks = plan.weeks ?? [];
  const totalWeeks = plan.totalWeeks ?? weeks.length;
  const current = weeks.find((week) => weekPhase(week, localToday()) === 'current');
  const nutritionist = (collaborations.data ?? []).find((entry) => entry.role?.includes('Nutritionist'));

  const openWeek = (week: FullPlanWeek) =>
    router.push({
      pathname: '/nutrition/plan/week/[weekNumber]',
      params: { weekNumber: String(week.weekNumber ?? 1), ...(planId ? { planId } : {}) },
    });

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <ScreenBar title={t('nutritionPlan.title')} backLabel={t('onboarding.back')} onBack={onBack} />
      <PlanHero
        planName={plan.planName ?? ''}
        coachName={nutritionist?.professionalName}
        dailyKcal={plan.globalSettings?.dailyKcal}
        currentWeek={current?.weekNumber}
        totalWeeks={totalWeeks}
      />
      <PlanTimeline plan={plan} onOpenWeek={openWeek} />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
    },
  });
