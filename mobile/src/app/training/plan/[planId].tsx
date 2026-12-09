import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { GetFullTrainingPlanResponse, WorkoutLogSummary } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { Text } from '@/components/Text';
import { ProgressSegments, SegmentedControl } from '@/components/ui';
import { AreaDisc } from '@/components/training/AreaDisc';
import { HeroCard } from '@/components/training/HeroCard';
import { Num } from '@/components/training/Num';
import { PageTop } from '@/components/training/PageTop';
import { TimelineRow } from '@/components/training/TimelineRow';
import { TrainingState } from '@/components/training/TrainingState';
import { isGuid, planRows } from '@/components/training/model';
import { useTrainerName } from '@/components/training/useTrainerName';
import { useFullTrainingPlan } from '@/hooks/useFullTrainingPlan';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type Tab = 'plan' | 'history';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day the plan's last week ends: `runsUntil`, else the start plus its weeks. */
function planEnd(plan: GetFullTrainingPlanResponse): Date | undefined {
  if (plan.runsUntil) return new Date(plan.runsUntil);
  if (!plan.startDate || !plan.totalWeeks) return undefined;
  return new Date(Date.parse(plan.startDate) + plan.totalWeeks * 7 * DAY_MS - DAY_MS);
}

/** The whole plan: where the client is in it, every week, and the history of finished workouts. */
export default function TrainingPlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ planId?: string }>();
  const planId = isGuid(params.planId) ? params.planId : undefined;
  const plan = useFullTrainingPlan(planId);
  const [tab, setTab] = useState<Tab>('plan');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  if (!planId || (plan.isError && getErrorStatus(plan.error) === 404)) {
    return <TrainingState kind="empty" title={t('training.plan.notFoundTitle')} body={t('training.plan.notFoundBody')} onBack={goBack} />;
  }
  if (plan.isPending) return <TrainingState kind="pending" onBack={goBack} />;
  if (isOfflineEmpty(plan)) return <TrainingState kind="offline" onBack={goBack} />;
  if (showsError(plan) || !plan.data) {
    return (
      <TrainingState
        kind="error"
        title={t('training.error.title')}
        body={t('training.error.body')}
        onBack={goBack}
        onRetry={() => void plan.refetch()}
      />
    );
  }
  return <PlanContent plan={plan.data} tab={tab} onTab={setTab} onBack={goBack} />;
}

type PlanContentProps = {
  plan: GetFullTrainingPlanResponse;
  tab: Tab;
  onTab: (tab: Tab) => void;
  onBack: () => void;
};

function PlanContent({ plan, tab, onTab, onBack }: PlanContentProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const trainer = useTrainerName();
  const rows = planRows(plan);
  const total = plan.totalWeeks ?? 0;
  const end = planEnd(plan);
  const endText = end ? new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(end) : '';
  const caption = [trainer, endText ? t('training.plan.ends', { date: endText }) : ''].filter(Boolean).join(' · ');

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
    >
      <PageTop title={t('training.plan.title')} actionLabel={t('training.back')} onAction={onBack} />
      <SegmentedControl<Tab>
        value={tab}
        onChange={onTab}
        options={[
          { value: 'plan', label: t('training.plan.tabPlan') },
          { value: 'history', label: t('training.plan.tabHistory') },
        ]}
      />
      {tab === 'plan' ? (
        <>
          <HeroCard>
            <View style={styles.head}>
              <AreaDisc initials={trainer ? trainer.charAt(0).toUpperCase() : undefined} />
              <Text variant="mixSectionLabel" color="mu" style={styles.caption}>
                {caption}
              </Text>
            </View>
            <View style={styles.titleRow}>
              <Num title size="rowNumber" numberOfLines={2} style={styles.planName}>
                {plan.planName ?? t('training.plan.title')}
              </Num>
              {plan.currentWeek ? (
                <View style={styles.figures}>
                  <Num size="weekNumber">{String(plan.currentWeek)}</Num>
                  <Text variant="mixSectionLabel" color="mu">
                    {t('training.plan.ofWeeks', { total })}
                  </Text>
                </View>
              ) : null}
            </View>
            {total > 0 ? <ProgressSegments total={total} filled={Math.max(0, (plan.currentWeek ?? 1) - 1)} /> : null}
          </HeroCard>
          <View style={styles.card}>
            {rows.map((row, index) => {
              const connector = index < rows.length - 1;
              switch (row.kind) {
                case 'past':
                  return (
                    <TimelineRow
                      key="past"
                      state="done"
                      muted
                      connector={connector}
                      title={row.from === row.to ? t('training.plan.week', { week: row.from }) : t('training.plan.weeks', { from: row.from, to: row.to })}
                      detail={t('training.plan.sessions', { count: row.sessions })}
                    />
                  );
                case 'now':
                  return (
                    <TimelineRow
                      key={`now-${row.week}`}
                      state="now"
                      connector={connector}
                      title={t('training.plan.week', { week: row.week })}
                      trailing={
                        <View style={styles.nowTag}>
                          <Text variant="mixPill" color="rI">{`${row.done} / ${row.total}`}</Text>
                        </View>
                      }
                      onPress={() => router.dismissTo('/training')}
                    />
                  );
                case 'next':
                  return (
                    <TimelineRow
                      key={`next-${row.week}`}
                      state="todo"
                      muted
                      connector={connector}
                      title={t('training.plan.week', { week: row.week })}
                      detail={t('training.plan.sessions', { count: row.sessions })}
                    />
                  );
                case 'preparing':
                  return (
                    <TimelineRow
                      key="preparing"
                      state="todo"
                      muted
                      connector={connector}
                      title={row.from === row.to ? t('training.plan.week', { week: row.from }) : t('training.plan.weeks', { from: row.from, to: row.to })}
                      detail={t('training.plan.preparing')}
                    />
                  );
              }
            })}
          </View>
        </>
      ) : (
        <History />
      )}
    </ScrollView>
  );
}

/** Finished workouts, newest first; a row opens its summary. */
function History() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const logs = useWorkoutLogs();
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' });

  if (logs.isPending) return <TrainingState kind="pending" />;
  if (isOfflineEmpty(logs)) return <TrainingState kind="offline" />;
  if (showsError(logs)) {
    return (
      <TrainingState kind="error" title={t('training.error.title')} body={t('training.error.body')} onRetry={() => void logs.refetch()} />
    );
  }
  const finished = (logs.data?.logs ?? []).filter((log: WorkoutLogSummary) => log.isCompleted);
  if (finished.length === 0) {
    return (
      <Text variant="mixBody" color="mu" style={styles.empty}>
        {t('training.history.empty')}
      </Text>
    );
  }

  return (
    <View style={styles.card}>
      {finished.map((log, index) => (
        <TimelineRow
          key={log.logId}
          state="done"
          connector={index < finished.length - 1}
          title={log.startedAt ? date.format(new Date(log.startedAt)) : ''}
          detail={[
            log.durationSeconds ? t('training.history.minutes', { count: Math.max(1, Math.round(log.durationSeconds / 60)) }) : '',
            t('training.units.sets', { count: log.setCount ?? 0 }),
            log.hasPR ? t('training.history.record') : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          onPress={() => router.push({ pathname: '/training/summary/[logId]', params: { logId: log.logId ?? '' } })}
        />
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.ground,
    },
    content: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.huge + theme.spacing.xl,
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: theme.spacing.huge,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    caption: {
      flex: 1,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    planName: {
      flex: 1,
      minWidth: 0,
    },
    figures: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    card: {
      paddingVertical: theme.spacing.xl,
      paddingHorizontal: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    nowTag: {
      paddingVertical: theme.spacing.xxs,
      paddingHorizontal: theme.spacing.sm - 1,
      borderRadius: theme.radii.sm,
      backgroundColor: theme.colors.rT,
    },
    empty: {
      textAlign: 'center',
      paddingVertical: theme.spacing.huge,
    },
  });
