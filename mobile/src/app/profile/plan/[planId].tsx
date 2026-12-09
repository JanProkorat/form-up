import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { getErrorStatus } from '@/api/errors';
import { isPlanId, planKind } from '@/api/plans';
import { coachInitials } from '@/api/professionals';
import { BeforeAfter } from '@/components/journey/BeforeAfter';
import { SummaryTile } from '@/components/journey/SummaryTile';
import { WeekBars } from '@/components/journey/WeekBars';
import {
  EMPTY_VALUE,
  changeLabel,
  dayRangeLabel,
  fromToLabel,
  parseTime,
  percentLabel,
  weeksBetween,
} from '@/components/journey/format';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { PageHeader } from '@/components/profile/PageHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, ListRow } from '@/components/ui';
import { useClientPlans } from '@/hooks/useClientPlans';
import { usePlanSummary } from '@/hooks/usePlanSummary';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Results of one plan: sessions or meals, weight and waist change, week-by-week meals and its before and after photos. */
export default function PlanSummaryScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{ planId?: string }>();
  const planId = typeof params.planId === 'string' ? params.planId : '';
  const valid = isPlanId(planId);

  const query = usePlanSummary(planId, valid);
  const plansQuery = useClientPlans();

  useEffect(() => {
    if (!valid) router.replace('/profile/journey');
  }, [valid, router]);

  const backLabel = t('onboarding.back');
  const goBack = () => router.back();

  if (valid && isOfflineEmpty(query)) {
    return <PlanState kind="offline" onBack={goBack} />;
  }

  if (!valid || query.isPending || query.data === undefined) {
    const notFound = valid && query.isError && getErrorStatus(query.error) === 404;
    return (
      <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap}>
        <PageHeader title={t('mixProfile.summary.title')} backLabel={backLabel} onBack={goBack} />
        <View style={styles.state}>
          {!valid || query.isPending ? (
            <ActivityIndicator color={theme.colors.mu} />
          ) : (
            <>
              <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
                {notFound ? t('journey.summary.notFound.title') : t('journey.summary.error.title')}
              </Text>
              <Text variant="mixBody" color="mu" style={styles.centered}>
                {notFound ? t('journey.summary.notFound.body') : t('journey.summary.error.body')}
              </Text>
              {notFound ? (
                <Button label={t('journey.summary.notFound.back')} onPress={() => router.back()} />
              ) : (
                <Button label={t('journey.error.retry')} onPress={() => void query.refetch()} />
              )}
            </>
          )}
        </View>
      </Screen>
    );
  }

  const summary = query.data;
  const kind = planKind(summary);
  const training = kind === 'training';
  const start = parseTime(summary.startDate);
  const end = parseTime(summary.endDate);
  const [firstName = '', ...rest] = (summary.coachName ?? '').trim().split(/\s+/);
  const coachFirstName = firstName;
  const meta = [
    coachFirstName,
    start !== null && end !== null ? dayRangeLabel(language, start, end) : null,
    start !== null && end !== null ? t('journey.summary.weeks', { count: weeksBetween(start, end) }) : null,
    summary.status === 'Active' ? t('journey.summary.activePlan') : t('journey.summary.completedPlan'),
  ]
    .filter(Boolean)
    .join(' · ');

  const done = summary.sessionsDone;
  const total = summary.sessionsTotal;
  const hasSessions = done !== undefined && total !== undefined;
  const mealsPercent = plansQuery.data?.find((plan) => plan.planId === summary.planId)?.mealsLoggedPercent;
  const shareDone = hasSessions && total > 0 ? percentLabel(t, language, (done / total) * 100) : null;
  const countFormat = new Intl.NumberFormat(language);
  const weeks = training ? [] : (summary.weeks ?? []);

  const firstTile = training
    ? {
        label: t('journey.summary.sessions'),
        value: hasSessions
          ? t('journey.summary.sessionsValue', { done: countFormat.format(done), total: countFormat.format(total) })
          : EMPTY_VALUE,
        detail: shareDone ? t('journey.summary.completedShare', { value: shareDone }) : '',
      }
    : {
        label: t('journey.summary.mealsLogged'),
        value: percentLabel(t, language, mealsPercent),
        detail: t('journey.summary.ofPlanned'),
      };

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <PageHeader title={summary.planName ?? ''} backLabel={backLabel} onBack={goBack} />

      {summary.coachName || meta ? (
        <View style={styles.meta}>
          {summary.coachName ? (
            <View
              style={[styles.avatar, { backgroundColor: training ? theme.colors.oT : theme.colors.gT }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text variant="mixButtonSmall" style={{ color: training ? theme.colors.oI : theme.colors.gI }}>
                {coachInitials({ firstName, lastName: rest.join(' ') })}
              </Text>
            </View>
          ) : null}
          {meta ? (
            <Text variant="mixSub" color="mu" style={styles.metaText}>
              {meta}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.tiles}>
        <SummaryTile {...firstTile} />
        <SummaryTile
          label={t('journey.summary.weight')}
          value={changeLabel(t, language, summary.weightStartKg, summary.weightEndKg, 'kg')}
          detail={fromToLabel(t, language, summary.weightStartKg, summary.weightEndKg, 'kg')}
        />
        <SummaryTile
          label={t('journey.summary.waist')}
          value={changeLabel(t, language, summary.waistStartCm, summary.waistEndCm, 'cm')}
          detail={fromToLabel(t, language, summary.waistStartCm, summary.waistEndCm, 'cm')}
        />
      </View>

      {weeks.length > 0 ? (
        <Card padded>
          <View style={styles.weekCard}>
            <View style={styles.weekHead}>
              <Text variant="mixSectionLabel" color="mu" style={styles.upper}>
                {t('mixProfile.summary.weekByWeek')}
              </Text>
              <Text variant="mixSub" color="mu">
                {t('mixProfile.summary.mealsEaten')}
              </Text>
            </View>
            <WeekBars weeks={weeks} />
          </View>
        </Card>
      ) : null}

      {summary.firstPhoto && summary.lastPhoto ? (
        <BeforeAfter first={summary.firstPhoto} last={summary.lastPhoto} />
      ) : null}

      {training && hasSessions ? (
        <Card>
          {/* The session list is built with the Training module; until then the row is shown, inert. */}
          <ListRow
            icon="list.bullet"
            iconTone="training"
            title={t('journey.summary.allSessions')}
            value={countFormat.format(done)}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    state: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.xl,
    },
    centered: {
      textAlign: 'center',
    },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.xxs,
    },
    avatar: {
      width: theme.sizes.chatAvatar + theme.spacing.xxs,
      height: theme.sizes.chatAvatar + theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    metaText: {
      flex: 1,
    },
    tiles: {
      flexDirection: 'row',
      gap: theme.spacing.xs,
    },
    weekCard: {
      gap: theme.spacing.sm,
    },
    weekHead: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    upper: {
      textTransform: 'uppercase',
    },
  });
