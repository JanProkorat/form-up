import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { PICK_QUALITY } from '@/api/photos';
import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import {
  isDecrease,
  joinNames,
  metricValueLabel,
  trendLabel,
} from '@/components/measurements/format';
import { MeasurementRow } from '@/components/measurements/MeasurementRow';
import {
  METRICS,
  latestValue,
  rangeStart,
  seriesChange,
  seriesSince,
  valueOf,
} from '@/components/measurements/metrics';
import type { Range } from '@/components/measurements/metrics';
import { OfflineBanner } from '@/components/OfflineBanner';
import { EMPTY_VALUE } from '@/components/profile/format';
import { PageHeader, RoundButton } from '@/components/profile/PageHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, SegmentedControl } from '@/components/ui';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useMeasurementHistory, usePlanStart } from '@/hooks/useMeasurementHistory';
import { useUploadPhoto } from '@/hooks/useUploadPhoto';
import { showsError } from '@/lib/queryState';
import { usePendingKeys } from '@/stores/outbox';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** The client's body measurements: latest values and trends per metric, plus the Log sheet (weight, photo, food). */
export default function MeasurementsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const language = i18n.language;
  const historyQuery = useMeasurementHistory();
  const pendingKeys = usePendingKeys();
  const planStartQuery = usePlanStart();
  const collaborationsQuery = useCollaborations();
  const upload = useUploadPhoto();
  const [chosenRange, setChosenRange] = useState<Range | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [now] = useState(() => Date.now());

  const entries = historyQuery.data ?? [];
  const planStart = planStartQuery.data ?? null;
  const planAvailable = planStart !== null;
  const defaultRange: Range = planAvailable ? 'plan' : 'month';
  const range: Range =
    chosenRange === null || (chosenRange === 'plan' && !planAvailable) ? defaultRange : chosenRange;
  const since = rangeStart(range, now, planStart);

  const rangeOptions: { value: Range; label: string }[] = [
    { value: 'month', label: t('measurements.ranges.month') },
    ...(planAvailable ? [{ value: 'plan' as const, label: t('measurements.ranges.plan') }] : []),
    { value: 'all', label: t('measurements.ranges.all') },
  ];

  const coachNames = (collaborationsQuery.data ?? [])
    .map((coach) => (coach.professionalName ?? '').trim().split(/\s+/)[0] ?? '')
    .filter((name) => name !== '');

  // While a measurement is still unsynced the footnote says when the coaches will see it.
  const hasUnsynced = pendingKeys.measurementAdded.size > 0;
  const names = joinNames(t, coachNames);
  const sharedLine = hasUnsynced
    ? coachNames.length > 0
      ? t('measurements.shared.pending', { count: coachNames.length, names })
      : t('measurements.shared.pendingUnknown')
    : coachNames.length > 0
      ? t('measurements.shared.line', { names })
      : null;

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICK_QUALITY,
      allowsMultipleSelection: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    upload.mutate(
      { uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.fileSize },
      { onError: () => Alert.alert(t('photos.errors.upload')) },
    );
  };

  const rows = METRICS.filter(
    (metric) => metric.key !== 'biceps' || latestValue(entries, metric) !== undefined,
  ).map((metric, index) => {
    const latest = latestValue(entries, metric);
    const values = seriesSince(entries, metric, since);
    const change = seriesChange(values);
    const isEstimate = metric.key === 'bodyFat';
    // The latest value is pending when the entry holding it is one the outbox still carries (keyed by measuredAt).
    const latestEntry = entries.find((entry) => valueOf(entry, metric) !== undefined);
    const pending =
      latestEntry !== undefined && [...pendingKeys.measurementAdded].some((key) => Date.parse(key) === latestEntry.at);
    return (
      <View key={metric.key} style={index > 0 ? styles.divider : undefined}>
        <MeasurementRow
          label={t(`measurements.metrics.${metric.key}`)}
          caption={
            isEstimate
              ? t('measurements.trend.estimate')
              : change === null
                ? undefined
                : trendLabel(t, language, range, change)
          }
          pending={pending}
          captionPositive={!isEstimate && change !== null && isDecrease(change)}
          values={values}
          value={latest === undefined ? EMPTY_VALUE : metricValueLabel(t, language, metric.unit, latest)}
        />
      </View>
    );
  });

  return (
    <View style={styles.root}>
      <Screen
        scroll
        gutter={theme.spacing.xl}
        topGap={theme.spacing.safeAreaGap}
        bottomInset={theme.spacing.huge}
        contentStyle={styles.content}
      >
        <PageHeader
          title={t('measurements.title')}
          backLabel={t('onboarding.back')}
          onBack={() => router.back()}
          trailing={
            <RoundButton label={t('measurements.add')} onPress={() => setSheetOpen(true)}>
              <SymbolView name="plus" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.mixCloseGlyph} />
            </RoundButton>
          }
        />
        <OfflineBanner />

        {historyQuery.isPending ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.mu} />
          </View>
        ) : showsError(historyQuery) ? (
          <View style={styles.state}>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t('measurements.error.history')}
            </Text>
            <Button label={t('measurements.error.retry')} variant="soft" size="small" onPress={() => void historyQuery.refetch()} />
          </View>
        ) : entries.length === 0 ? (
          <Card padded>
            <View style={styles.empty}>
              <Text variant="mixRowTitle" style={styles.centered}>
                {t('measurements.empty.title')}
              </Text>
              <Text variant="mixBody" color="mu" style={styles.centered}>
                {t('measurements.empty.body')}
              </Text>
            </View>
          </Card>
        ) : (
          <>
            <SegmentedControl options={rangeOptions} value={range} onChange={setChosenRange} />
            <Card>{rows}</Card>
          </>
        )}

        {sharedLine !== null ? (
          <View style={styles.shared}>
            <SymbolView name="info.circle" tintColor={theme.colors.mu} size={theme.sizes.measureInfoGlyph} />
            <Text variant="mixSub" color="mu" style={styles.sharedText}>
              {sharedLine}
            </Text>
          </View>
        ) : null}
      </Screen>

      <AddMeasurementSheet
        visible={sheetOpen}
        entries={entries}
        onClose={() => setSheetOpen(false)}
        onPhoto={() => void pickPhoto()}
        // The add-food flow lives on the Nutrition tab (off-plan sheet); there is no standalone route.
        onFood={() => router.push('/(tabs)/nutrition')}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    content: {
      gap: theme.spacing.md,
    },
    state: {
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.xxl,
    },
    empty: {
      gap: theme.spacing.xxs,
      paddingVertical: theme.spacing.lg,
    },
    centered: {
      textAlign: 'center',
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    shared: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.xxs,
    },
    sharedText: {
      flex: 1,
    },
  });
