import type { ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PlanState } from '@/components/nutrition/plan/PlanState';
import { NutritionNoCoach } from '@/components/nutrition/tab/NutritionNoCoach';
import { NutritionUpcoming } from '@/components/nutrition/tab/NutritionUpcoming';
import { NutritionPlanView, isMissingPlan } from '@/components/nutrition/tab/NutritionPlanView';
import { TabHeader } from '@/components/nutrition/tab/TabHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { TabFade } from '@/components/TabFade';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { coveredCollaborations } from '@/components/today/collaborationRoles';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useNutritionWeekPlan } from '@/hooks/useNutritionWeekPlan';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useUpcomingNutritionPlan } from '@/hooks/useUpcomingNutritionPlan';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export default function NutritionScreen() {
  return (
    <TabFade>
      <NutritionContent />
    </TabFade>
  );
}

function NutritionContent() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const collaborations = useCollaborations();
  const weekPlan = useNutritionWeekPlan();
  const upcoming = useUpcomingNutritionPlan();
  const { refreshing, onRefresh } = usePullToRefresh();
  const barClearance = theme.sizes.tabBar + theme.sizes.tabBarBottom + theme.spacing.xxl;

  const screen = (content: ReactNode, withShortcuts = false) => (
    <Screen
      scroll
      collapseTabBar
      header={
        <View style={styles.header}>
          <TabHeader withShortcuts={withShortcuts} />
          <OfflineBanner />
        </View>
      }
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={barClearance}
      contentStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.colors.mu}
          colors={[theme.colors.mu]}
        />
      }
    >
      {content}
    </Screen>
  );

  if (weekPlan.data) {
    return screen(<NutritionPlanView week={weekPlan.data} />, true);
  }

  if (weekPlan.isPending || (showsError(weekPlan) && isMissingPlan(weekPlan.error) && (collaborations.isPending || upcoming.isPending))) {
    return screen(
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.mu} />
      </View>,
    );
  }

  if (isOfflineEmpty(weekPlan)) {
    return <PlanState kind="offline" />;
  }

  if (showsError(weekPlan) && !isMissingPlan(weekPlan.error)) {
    return screen(
      <View style={styles.center}>
        <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
          {t('nutritionTab.error.title')}
        </Text>
        <Text variant="mixBody" color="mu" style={styles.centered}>
          {t('nutritionTab.error.body')}
        </Text>
        <Button label={t('nutritionTab.retry')} onPress={() => void weekPlan.refetch()} />
      </View>,
    );
  }

  // No published plan: a linked nutritionist is still building it, otherwise offer to find one.
  const covering = showsError(collaborations) ? [] : coveredCollaborations(collaborations.data ?? []);
  const nutritionist = covering.find((entry) => entry.roles.includes('Nutritionist'));
  // A published plan that starts later wins over the waiting and empty states.
  if (upcoming.plan) {
    return screen(
      <NutritionUpcoming
        plan={upcoming.plan}
        collaboration={nutritionist?.collaboration}
        onlyCollaboration={covering.length === 1}
        today={upcoming.today}
      />,
    );
  }
  const first = nutritionist?.collaboration.professionalName?.trim().split(/\s+/)[0] ?? '';
  return screen(<NutritionNoCoach linked={nutritionist ? { firstName: first } : undefined} />);
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    header: {
      gap: theme.spacing.lg,
    },
    content: {
      gap: theme.spacing.xl,
    },
    center: {
      gap: theme.spacing.xl,
      paddingVertical: theme.spacing.huge,
    },
    centered: {
      textAlign: 'center',
    },
  });
