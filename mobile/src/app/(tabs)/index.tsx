import type { ReactNode } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { TabFade } from '@/components/TabFade';
import { Text } from '@/components/Text';
import {
  COACH_ROLES,
  coveredCollaborations,
  offeredInvites,
} from '@/components/today/collaborationRoles';
import type { CoachRole } from '@/components/today/collaborationRoles';
import { CoachProgressView } from '@/components/today/mix/CoachProgressView';
import { NoCoachView } from '@/components/today/mix/NoCoachView';
import { OfflineView } from '@/components/today/mix/OfflineView';
import { RunningView } from '@/components/today/mix/RunningView';
import { StartsLaterView } from '@/components/today/mix/StartsLaterView';
import { TodayActions } from '@/components/today/mix/TodayActions';
import { TodoRows } from '@/components/today/tasks/TodoRows';
import { hasRunningPlan, selectAreaBlocks } from '@/components/today/todayBlocks';
import { isActivePlan } from '@/api/plans';
import { useClientPlans } from '@/hooks/useClientPlans';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useInvites } from '@/hooks/useInvites';
import { useLocalDayChange } from '@/hooks/useLocalDayChange';
import { useProfile } from '@/hooks/useProfile';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const unique = <T,>(values: readonly T[]): T[] => Array.from(new Set(values));

/** Ghost number behind the title: how far along the client is (board `Today*`). */
const GHOST = { start: '01', linked: '02', building: '03', startsLater: '04' } as const;

export default function TodayScreen() {
  return (
    <TabFade>
      <TodayContent />
    </TabFade>
  );
}

function TodayContent() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { data: profile } = useProfile();
  const collaborations = useCollaborations();
  const invites = useInvites();
  const plans = useClientPlans();
  const today = useLocalDayChange();
  const { refreshing, onRefresh } = usePullToRefresh();
  const barClearance = theme.sizes.tabBar + theme.sizes.tabBarBottom + theme.spacing.xxl;

  if (!profile) {
    return <Screen>{null}</Screen>;
  }

  const screen = (ghost: string, content: ReactNode, tight = false, header?: ReactNode) => (
    <Screen
      scroll
      collapseTabBar
      header={
        <View style={styles.header}>
          {header ?? (
            <MixHeader
              title={t('todayMix.title')}
              ghost={ghost}
              topGap={theme.spacing.xxxl}
              trailing={<TodayActions />}
              offlineBanner={false}
            />
          )}
          <OfflineBanner />
        </View>
      }
      topGap={theme.spacing.safeAreaGap}
      bottomInset={barClearance}
      contentStyle={tight ? styles.contentTight : styles.content}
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

  const offline = screen('03', <OfflineView onRetry={() => void onRefresh()} />);
  const searchCoach = (role: CoachRole) => router.push({ pathname: '/coach-search', params: { role } });

  // A failed collaborations lookup falls back to what the profile says, as before.
  // Nothing saved and no connection: say so instead of showing the "find a coach" fallback.
  if (isOfflineEmpty(collaborations)) {
    return offline;
  }

  const covering = showsError(collaborations) ? null : coveredCollaborations(collaborations.data ?? []);

  if (covering !== null) {
    const waitingForData =
      collaborations.isPending || invites.isPending || (covering.length > 0 && plans.isPending);
    if (waitingForData) {
      return screen(GHOST.start, null);
    }

    const coveredRoles = unique(covering.flatMap((entry) => entry.roles));
    const missing: CoachRole[] = COACH_ROLES.filter((role) => !coveredRoles.includes(role));
    const offers = offeredInvites(invites.data ?? [], missing);

    if (covering.length === 0) {
      return screen(GHOST.start, <NoCoachView missing={missing} offers={offers} />);
    }

    if (isOfflineEmpty(plans)) {
      return offline;
    }

    if (!showsError(plans)) {
      const areaBlocks = selectAreaBlocks(plans.data ?? [], covering, today);
      // Once any area has an Active plan, each area gets its own block instead of the progress card.
      if (areaBlocks !== null) {
        if (hasRunningPlan(areaBlocks)) {
          return screen(
            GHOST.building,
            <RunningView blocks={areaBlocks} missing={missing} today={today} onAddCoach={searchCoach} />,
            true,
          );
        }
        if (areaBlocks.some((block) => block.state.kind === 'startsLater')) {
          return screen(
            GHOST.startsLater,
            <StartsLaterView blocks={areaBlocks} covering={covering} missing={missing} onAddCoach={searchCoach} />,
          );
        }
        const building = covering
          .map((entry) => ({
            collaboration: entry.collaboration,
            roles: entry.roles.filter(
              (role) => areaBlocks.find((block) => block.role === role)?.state.kind === 'building',
            ),
          }))
          .filter((entry) => entry.roles.length > 0);
        if (building.length > 0) {
          return screen(
            GHOST.building,
            <CoachProgressView entries={building} missing={missing} onAddCoach={searchCoach} />,
          );
        }
      }
    }

    if (!showsError(plans) && !(plans.data ?? []).some(isActivePlan)) {
      // No plan is Active here, so every covered role is still unpublished.
      const progress = covering.filter((entry) => entry.roles.length > 0);

      if (progress.length > 0) {
        const single = progress.length === 1 && progress[0]?.roles.length === 1;
        return screen(
          single ? GHOST.linked : GHOST.building,
          <CoachProgressView entries={progress} missing={missing} onAddCoach={searchCoach} />,
        );
      }
    }
  }

  const linked = profile.linkedRoles ?? [];
  const missingRoles = COACH_ROLES.filter((role) => !linked.includes(role));
  const noCoach = !profile.hasActiveLink && linked.length === 0;

  return screen(
    noCoach ? GHOST.start : GHOST.linked,
    missingRoles.length > 0 ? (
      <NoCoachView missing={missingRoles} offers={[]} />
    ) : (
      <>
        <Text variant="mixBody" color="mu">
          {t('today.linkedBody')}
        </Text>
        <TodoRows />
      </>
    ),
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    header: {
      gap: theme.spacing.lg,
    },
    content: {
      gap: theme.spacing.md,
    },
    contentTight: {
      gap: theme.spacing.md,
    },
  });
