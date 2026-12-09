import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { ClientOwnPlanItem, FullPlanWeek } from '@/api/generated';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { ScreenBar } from '@/components/nutrition/plan/ScreenBar';
import { formatShortDate, isoDay, localToday } from '@/components/nutrition/plan/model';
import { OtherPlans } from '@/components/nutrition/plans/OtherPlans';
import type { OtherPlanRow } from '@/components/nutrition/plans/OtherPlans';
import { PlanHero } from '@/components/nutrition/plans/PlanHero';
import { PlanTimeline } from '@/components/nutrition/plans/PlanTimeline';
import { groupNutritionPlans, planWeeks } from '@/components/nutrition/plans/model';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/ui';
import { useClientPlans } from '@/hooks/useClientPlans';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useFullNutritionPlan } from '@/hooks/useFullNutritionPlan';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Plans: the running plan with its week timeline (overview merged), then the client's other plans. */
export default function NutritionPlansScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const plans = useClientPlans();
  const collaborations = useCollaborations();
  const language = i18n.language;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));
  const screenTitle = t('nutritionLibrary.plans.title');

  const today = localToday();
  const sections = useMemo(() => groupNutritionPlans(plans.data, today), [plans.data, today]);

  if (plans.isPending) {
    return <PlanState kind="pending" screenTitle={screenTitle} onBack={goBack} />;
  }
  if (isOfflineEmpty(plans)) {
    return <PlanState kind="offline" screenTitle={screenTitle} onBack={goBack} />;
  }
  if (showsError(plans)) {
    return (
      <PlanState
        kind="error"
        title={t('nutritionPlan.error.title')}
        body={t('nutritionPlan.error.body')}
        screenTitle={screenTitle}
        onBack={goBack}
        onRetry={() => void plans.refetch()}
      />
    );
  }

  const focus = sections.current[0] ?? sections.upcoming[0] ?? sections.past[0];
  if (!focus) {
    return (
      <PlanState
        kind="empty"
        title={t('nutritionPlans.empty.title')}
        body={t('nutritionPlans.empty.body')}
        screenTitle={screenTitle}
        onBack={goBack}
      />
    );
  }

  const nutritionist = (collaborations.data ?? []).find((entry) => entry.role?.includes('Nutritionist'));
  const detailOf = (plan: ClientOwnPlanItem, kind: 'upcoming' | 'current' | 'past'): string =>
    kind === 'upcoming'
      ? t('nutritionLibrary.plans.from', { date: formatShortDate(language, isoDay(plan.startDate)) })
      : kind === 'current'
        ? t('nutritionLibrary.plans.running')
        : t('nutritionLibrary.plans.finished');
  const others: OtherPlanRow[] = [
    ...sections.upcoming.map((plan) => ({ plan, kind: 'upcoming' as const })),
    ...sections.current.map((plan) => ({ plan, kind: 'current' as const })),
    ...sections.past.map((plan) => ({ plan, kind: 'past' as const })),
  ]
    .filter(({ plan }) => plan !== focus)
    .map(({ plan, kind }) => ({ planId: plan.planId ?? '', title: plan.planName ?? '', detail: detailOf(plan, kind) }));

  const openPlan = (planId: string) => router.push({ pathname: '/nutrition/plan', params: { planId } });

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <ScreenBar title={screenTitle} backLabel={t('onboarding.back')} onBack={goBack} />
      <PlanHero
        planName={focus.planName ?? ''}
        coachName={nutritionist?.professionalName}
        dailyKcal={focus.dailyKcal}
        currentWeek={focus.currentWeek}
        totalWeeks={planWeeks(focus)}
      />
      <FocusTimeline planId={focus.planId ?? ''} />
      <OtherPlans rows={others} onOpen={openPlan} />
    </Screen>
  );
}

/** The week timeline of the plan at the top; a plan that cannot be loaded leaves just the hero card. */
function FocusTimeline({ planId }: { planId: string }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const plan = useFullNutritionPlan(planId);

  if (plan.isPending) {
    return (
      <Card padded style={styles.pending}>
        <ActivityIndicator color={theme.colors.ink} />
      </Card>
    );
  }
  if (!plan.data) return null;

  const openWeek = (week: FullPlanWeek) =>
    router.push({
      pathname: '/nutrition/plan/week/[weekNumber]',
      params: { weekNumber: String(week.weekNumber ?? 1), planId },
    });
  return <PlanTimeline plan={plan.data} onOpenWeek={openWeek} />;
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
    },
    pending: {
      alignItems: 'center',
      paddingVertical: theme.spacing.huge,
    },
  });
