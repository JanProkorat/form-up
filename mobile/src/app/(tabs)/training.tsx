import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { GetFullTrainingPlanResponse, GetTodaySessionResponse } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { TabFade } from '@/components/TabFade';
import { Text } from '@/components/Text';
import { GhostNumber } from '@/components/ui';
import { HeroCard } from '@/components/training/HeroCard';
import { IconButton } from '@/components/training/IconButton';
import { Num } from '@/components/training/Num';
import { TimelineRow } from '@/components/training/TimelineRow';
import { TodayCard } from '@/components/training/TodayCard';
import { TrainingState } from '@/components/training/TrainingState';
import { WeekStrip } from '@/components/training/WeekStrip';
import {
  currentWeekOf,
  findSession,
  fromSessionDto,
  fromTrainingSession,
  isSessionDone,
  isoWeekday,
  weekSessions,
  weekStrip,
} from '@/components/training/model';
import type { PlannedSession } from '@/components/training/model';
import { useFullTrainingPlan } from '@/hooks/useFullTrainingPlan';
import { useLocalDayChange } from '@/hooks/useLocalDayChange';
import { useTodayTrainingSession } from '@/hooks/useTodayTrainingSession';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Today's sessions, preferring the plan's copy (it carries the duration and the done state). */
function todaysSessions(today: GetTodaySessionResponse, plan: GetFullTrainingPlanResponse | undefined): PlannedSession[] {
  return (today.sessions ?? []).map((session) => {
    const fromPlan = findSession(plan, session.sessionId ?? '');
    return fromPlan
      ? fromSessionDto(fromPlan)
      : fromTrainingSession(session, false);
  });
}

/** The Training tab: today's session, then this week of the plan. */
export default function TrainingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const today = useTodayTrainingSession();
  const planId = today.data?.planId;
  const plan = useFullTrainingPlan(planId);
  const day = useLocalDayChange();

  if (today.isPending) {
    return (
      <TabFade>
        <TrainingState kind="pending" />
      </TabFade>
    );
  }
  if (isOfflineEmpty(today)) {
    return (
      <TabFade>
        <TrainingState kind="offline" />
      </TabFade>
    );
  }
  if (showsError(today) && getErrorStatus(today.error) !== 404) {
    return (
      <TabFade>
        <TrainingState
          kind="error"
          title={t('training.error.title')}
          body={t('training.error.body')}
          onRetry={() => void today.refetch()}
        />
      </TabFade>
    );
  }
  if (!today.data || !planId) {
    return (
      <TabFade>
        <TrainingState kind="empty" title={t('training.empty.title')} body={t('training.empty.body')} />
      </TabFade>
    );
  }

  const sessions = todaysSessions(today.data, plan.data);
  const week = currentWeekOf(plan.data);
  const weekItems = weekSessions(week);
  const doneCount = weekItems.filter(isSessionDone).length;
  // From the tracked day, with a time so it parses as local midnight and not as UTC.
  const weekday = isoWeekday(new Date(`${day}T00:00:00`));
  const openSession = (sessionId: string) =>
    router.push({ pathname: '/training/session/[sessionId]', params: { sessionId, planId } });

  return (
    <TabFade>
      <Screen scroll collapseTabBar gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} bottomInset={theme.spacing.huge * 3} contentStyle={styles.content}>
        {today.data.currentWeek ? <GhostNumber>{String(today.data.currentWeek).padStart(2, '0')}</GhostNumber> : null}
        <View style={styles.top}>
          <MixHeader
            title={t('tabs.training')}
            offlineBanner={false}
            trailing={
              <IconButton
                symbol="ellipsis"
                label={t('training.more')}
                onPress={() => router.push({ pathname: '/training/plan/[planId]', params: { planId } })}
              />
            }
          />
        </View>

        {week ? <WeekStrip cells={weekStrip(week, weekday)} label={t('training.week.stripLabel')} /> : null}

        {sessions.length > 0 ? (
          sessions.map((session) => <TodayCard key={session.id} session={session} onPress={() => openSession(session.id)} />)
        ) : (
          <HeroCard>
            <Num title size="rowNumber">
              {t('training.today.restTitle')}
            </Num>
            <Text variant="mixBody" color="mu">
              {t('training.today.restBody')}
            </Text>
          </HeroCard>
        )}

        {week ? (
          <View style={styles.card} accessibilityLabel={t('training.week.thisWeek')}>
            <View style={styles.cardHead}>
              <Num title size="rowNumber" style={styles.cardTitle}>
                {t('training.week.of', { week: week.weekNumber, total: plan.data?.totalWeeks ?? week.weekNumber })}
              </Num>
              <Num size="rowNumber">{`${doneCount}/${weekItems.length}`}</Num>
              <Text variant="mixSectionLabel" color="mu">
                {t('training.week.done')}
              </Text>
            </View>
            {weekItems.map((item, index) => {
              const done = isSessionDone(item);
              return (
                <TimelineRow
                  key={item.sessionId}
                  state={done ? 'done' : 'todo'}
                  muted
                  title={item.name ?? ''}
                  detail={t(`training.weekdays.short.${item.dayOfWeek ?? 1}`)}
                  connector={index < weekItems.length - 1}
                  onPress={() => openSession(item.sessionId ?? '')}
                />
              );
            })}
          </View>
        ) : null}
      </Screen>
    </TabFade>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    top: {
      marginBottom: theme.spacing.lg,
    },
    card: {
      paddingVertical: theme.spacing.xl,
      paddingHorizontal: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
      paddingBottom: theme.spacing.md,
      marginBottom: theme.spacing.snug,
      borderBottomWidth: theme.sizes.border,
      borderBottomColor: theme.colors.line,
    },
    cardTitle: {
      flex: 1,
    },
  });
