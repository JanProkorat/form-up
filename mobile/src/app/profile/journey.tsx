import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isActivePlan, planKind } from '@/api/plans';
import { JourneyChart } from '@/components/journey/JourneyChart';
import { JourneyError } from '@/components/journey/JourneyError';
import { PlanRow } from '@/components/journey/PlanRow';
import {
  changeLabel,
  domainOf,
  fromToLabel,
  parseTime,
  planWindow,
} from '@/components/journey/format';
import type { PlanBand, SeriesPoint, Unit } from '@/components/journey/format';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PageHeader } from '@/components/profile/PageHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, SegmentedControl } from '@/components/ui';
import { useClientPlans } from '@/hooks/useClientPlans';
import { useJourneyPhotos } from '@/hooks/useJourneyPhotos';
import { useJourneySeries } from '@/hooks/useJourneySeries';
import { usePlanSummaries } from '@/hooks/usePlanSummary';
import { showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type Tab = 'weight' | 'waist' | 'photos';
type Metric = Exclude<Tab, 'photos'>;

const UNITS: Record<Metric, Unit> = { weight: 'kg', waist: 'cm' };

/** The client's whole journey: weight or waist over time against their plans, plus the list of plans. */
export default function JourneyScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const [metric, setMetric] = useState<Metric>('weight');
  // Fixed for the lifetime of the screen so the chart and the plan rows agree on "now".
  const [now] = useState(() => Date.now());

  const seriesQuery = useJourneySeries();
  const photosQuery = useJourneyPhotos();
  const plansQuery = useClientPlans();

  const plans = useMemo(() => {
    const items = [...(plansQuery.data ?? [])];
    return items.sort((a, b) => {
      const activeA = isActivePlan(a);
      const activeB = isActivePlan(b);
      if (activeA !== activeB) return activeA ? -1 : 1;
      if (activeA && planKind(a) !== planKind(b)) return planKind(a) === 'training' ? -1 : 1;
      return (parseTime(b.startDate) ?? 0) - (parseTime(a.startDate) ?? 0);
    });
  }, [plansQuery.data]);

  const finishedIds = plans.filter((plan) => !isActivePlan(plan)).map((plan) => plan.planId ?? '');
  const summaries = usePlanSummaries(finishedIds);
  const summaryById = new Map(finishedIds.map((id, index) => [id, summaries[index]?.data]));

  const bands = useMemo<PlanBand[]>(
    () =>
      plans.flatMap((plan) => {
        const window = planWindow(plan, now, isActivePlan(plan));
        return window ? [{ kind: planKind(plan), ...window }] : [];
      }),
    [plans, now],
  );

  const measurements = seriesQuery.data;
  const points = useMemo<SeriesPoint[]>(
    () =>
      (measurements ?? []).flatMap((point) => {
        const value = metric === 'weight' ? point.weightKg : point.waistCm;
        return value === undefined ? [] : [{ at: point.at, value }];
      }),
    [measurements, metric],
  );
  const domain = useMemo(
    () =>
      domainOf([
        ...(measurements ?? []).map((point) => point.at),
        ...bands.flatMap((band) => [band.from, band.to]),
      ]),
    [measurements, bands],
  );

  const first = points[0];
  const last = points[points.length - 1];
  const unit = UNITS[metric];
  const photoDates = photosQuery.data ?? [];

  const options: { value: Tab; label: string }[] = [
    { value: 'weight', label: t('journey.tabs.weight') },
    { value: 'waist', label: t('journey.tabs.waist') },
    { value: 'photos', label: t('journey.tabs.photos') },
  ];
  // Photos opens its own screen; the chart keeps showing the last measurement tab.
  const onTab = (tab: Tab) => {
    if (tab === 'photos') {
      router.push('/profile/photos');
      return;
    }
    setMetric(tab);
  };

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <PageHeader title={t('journey.title')} backLabel={t('onboarding.back')} onBack={() => router.back()} />
      <OfflineBanner />

      <SegmentedControl options={options} value={metric} onChange={onTab} />

      <Card padded>
        {seriesQuery.isPending ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.mu} />
          </View>
        ) : showsError(seriesQuery) ? (
          <JourneyError
            message={t('journey.error.series')}
            retryLabel={t('journey.error.retry')}
            onRetry={() => void seriesQuery.refetch()}
          />
        ) : first && last && points.length >= 2 && domain ? (
          <View style={styles.chart}>
            <View style={styles.headline}>
              <Text variant="mixNum" accessibilityRole="header">
                {changeLabel(t, language, first.value, last.value, unit)}
              </Text>
              <Text variant="mixSectionLabel" color="mu" style={styles.upper}>
                {fromToLabel(t, language, first.value, last.value, unit)}
              </Text>
            </View>
            <JourneyChart points={points} bands={bands} photoDates={photoDates} domain={domain} />
            {showsError(photosQuery) ? (
              <JourneyError
                message={t('journey.error.photos')}
                retryLabel={t('journey.error.retry')}
                onRetry={() => void photosQuery.refetch()}
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.state}>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t(`journey.chart.empty.${metric}`)}
            </Text>
          </View>
        )}
      </Card>

      <Card>
        {plansQuery.isPending ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.mu} />
          </View>
        ) : showsError(plansQuery) ? (
          <JourneyError
            message={t('journey.error.plans')}
            retryLabel={t('journey.error.retry')}
            onRetry={() => void plansQuery.refetch()}
          />
        ) : plans.length === 0 ? (
          <View style={styles.state}>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t('journey.plans.empty')}
            </Text>
          </View>
        ) : (
          plans.map((plan, index) => {
            const planId = plan.planId ?? '';
            return (
              <View key={planId} style={index > 0 ? styles.planDivider : undefined}>
                <PlanRow
                  plan={plan}
                  now={now}
                  summary={summaryById.get(planId)}
                  onPress={
                    isActivePlan(plan) ? undefined : () => router.push(`/profile/plan/${planId}`)
                  }
                />
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    chart: {
      gap: theme.spacing.md,
    },
    headline: {
      flexDirection: 'row',
      alignItems: 'baseline',
      flexWrap: 'wrap',
      columnGap: theme.spacing.snug,
    },
    upper: {
      textTransform: 'uppercase',
    },
    state: {
      alignItems: 'center',
      paddingVertical: theme.spacing.xxl,
    },
    centered: {
      textAlign: 'center',
    },
    planDivider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
  });
