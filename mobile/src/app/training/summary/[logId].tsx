import { useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path } from 'react-native-svg';

import { getErrorStatus } from '@/api/errors';
import { trainingFailure } from '@/api/training';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, SectionLabel } from '@/components/ui';
import { AreaDisc } from '@/components/training/AreaDisc';
import { FooterBar } from '@/components/training/FooterBar';
import { IconButton } from '@/components/training/IconButton';
import { Num } from '@/components/training/Num';
import { TrainingState } from '@/components/training/TrainingState';
import { draftOf, forgetDraft } from '@/components/training/live';
import { findSession, findWeekOf, isGuid } from '@/components/training/model';
import { useTrainerName } from '@/components/training/useTrainerName';
import { useFullTrainingPlan } from '@/hooks/useFullTrainingPlan';
import { useWorkoutLog } from '@/hooks/useWorkoutLog';
import { useWorkoutLogActions } from '@/hooks/useWorkoutLogActions';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { trainingScale, useTheme } from '@/theme';
import type { Theme } from '@/theme';

const MAX_NOTE_LENGTH = 2000;

/** The finished workout: totals, personal records, and a note for the trainer. Done completes the log. */
export default function WorkoutSummaryScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{ logId?: string; planId?: string; sessionId?: string }>();
  const logId = isGuid(params.logId) ? params.logId : undefined;
  const log = useWorkoutLog(logId);
  const planId = isGuid(params.planId) ? params.planId : log.data?.planId;
  const plan = useFullTrainingPlan(planId);
  const trainer = useTrainerName();
  const actions = useWorkoutLogActions();
  const [note, setNote] = useState('');
  const [openedAt] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const toToday = () => router.dismissTo('/');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  if (!logId || (log.isError && getErrorStatus(log.error) === 404)) {
    return <TrainingState kind="empty" title={t('training.notFound.title')} body={t('training.notFound.body')} onBack={goBack} />;
  }
  if (log.isPending) return <TrainingState kind="pending" onBack={goBack} />;
  if (isOfflineEmpty(log)) return <TrainingState kind="offline" onBack={goBack} />;
  if (showsError(log) || !log.data) {
    return (
      <TrainingState
        kind="error"
        title={t('training.error.title')}
        body={t('training.error.body')}
        onBack={goBack}
        onRetry={() => void log.refetch()}
      />
    );
  }

  const detail = log.data;
  const completed = detail.isCompleted === true;
  const sessionId = isGuid(params.sessionId) ? params.sessionId : detail.sessionId;
  const session = sessionId ? findSession(plan.data, sessionId) : undefined;
  const week = sessionId ? findWeekOf(plan.data, sessionId) : undefined;
  const sets = (detail.exercises ?? []).flatMap((exercise) => exercise.sets ?? []);
  const seconds = detail.durationSeconds ?? Math.max(0, Math.round((openedAt - Date.parse(detail.startedAt ?? '')) / 1000));
  const minutes = Math.max(1, Math.round(seconds / 60));
  const tonnes = sets.reduce((sum, set) => sum + (set.weightKg ?? 0) * (set.reps ?? 0), 0) / 1000;
  const records = (detail.exercises ?? [])
    .map((exercise) => ({ name: exercise.exerciseName ?? '', best: [...(exercise.sets ?? [])].reverse().find((set) => set.isPR) }))
    .filter((record) => record.best !== undefined);
  const weekday = session?.dayOfWeek ? t(`today.areaBlocks.weekday.${session.dayOfWeek}`) : '';
  const caption = [week?.weekNumber ? t('training.summary.week', { week: week.weekNumber }) : '', weekday].filter(Boolean).join(' · ');
  const numberFormat = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  // Same digits as the workout stepper, so a 62.25 kg record is not rounded.
  const weightFormat = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });

  const finish = async () => {
    setBusy(true);
    try {
      const draft = draftOf(logId);
      const text = note.trim();
      if (!completed && text && draft) {
        try {
          await actions.save.mutateAsync({ logId, request: { ...draft, notes: text } });
        } catch {
          Alert.alert(t('training.errors.title'), t('training.summary.noteFailed'));
          return;
        }
      }
      if (!completed) {
        try {
          await actions.complete.mutateAsync(logId);
        } catch (error) {
          // A duplicate finish means the workout is already done.
          if (trainingFailure(error) !== 'alreadyCompleted') {
            Alert.alert(t('training.errors.title'), t(`training.errors.${trainingFailure(error)}`));
            return;
          }
        }
      }
      forgetDraft(logId);
      toToday();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Screen scroll gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} bottomInset={theme.spacing.xl} contentStyle={styles.content}>
        <MixHeader
          title={session?.name ?? t('training.summary.title')}
          trailing={<IconButton symbol="xmark" label={t('common.close')} onPress={() => void finish()} />}
          offlineBanner={false}
        />
        <View style={styles.done}>
          <Svg width={trainingScale.doneRing} height={trainingScale.doneRing} viewBox="0 0 120 120" accessibilityLabel={t('training.summary.done')}>
            <Circle cx={60} cy={60} r={50} fill="none" stroke={theme.colors.done} strokeWidth={12} />
            <Path d="M40 61l14 14 27-29" fill="none" stroke={theme.colors.done} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          <Num title size="doneTitle" color="done">
            {t('training.summary.done')}
          </Num>
          {caption ? (
            <View style={styles.caption}>
              <AreaDisc />
              <Text variant="mixSectionLabel" color="mu">
                {caption}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.tiles}>
          <Tile value={String(minutes)} unit={t('training.units.min')} />
          <Tile value={String(sets.length)} unit={t('training.units.sets', { count: sets.length })} />
          {tonnes > 0 ? <Tile value={numberFormat.format(tonnes)} unit={t('training.units.tonnes')} /> : null}
        </View>

        {records.length > 0 ? (
          <View style={styles.card}>
            <SectionLabel>{t('training.summary.records')}</SectionLabel>
            {records.map((record, index) => (
              <View key={`${record.name}-${index}`} style={[styles.row, index > 0 && styles.divider]}>
                <Text variant="mixRowTitle" numberOfLines={1} style={styles.rowName}>
                  {record.name}
                </Text>
                <Num size="rowNumber">{`${weightFormat.format(record.best?.weightKg ?? 0)} × ${record.best?.reps ?? 0}`}</Num>
              </View>
            ))}
          </View>
        ) : null}

        {completed ? null : (
          <TextInput
            accessibilityLabel={trainer ? t('training.summary.noteFor', { name: trainer }) : t('training.summary.note')}
            placeholder={trainer ? t('training.summary.noteFor', { name: trainer }) : t('training.summary.note')}
            placeholderTextColor={theme.colors.mu}
            value={note}
            onChangeText={setNote}
            maxLength={MAX_NOTE_LENGTH}
            style={styles.input}
          />
        )}
      </Screen>
      <FooterBar>
        <Button size="full" label={t('training.summary.finish')} disabled={busy} onPress={() => void finish()} />
      </FooterBar>
    </View>
  );
}

function Tile({ value, unit }: { value: string; unit: string }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${value} ${unit}`}>
      <Num size="tileNumber">{value}</Num>
      <Text variant="mixSectionLabel" color="mu">
        {unit}
      </Text>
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
    },
    done: {
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingTop: theme.spacing.xxs,
      paddingBottom: theme.spacing.xs,
    },
    caption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    tiles: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
    },
    tile: {
      flex: 1,
      gap: theme.spacing.xxs,
      padding: theme.spacing.lg,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    card: {
      paddingVertical: theme.spacing.xl,
      paddingHorizontal: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      minHeight: theme.sizes.mixRow,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    rowName: {
      flex: 1,
      minWidth: 0,
    },
    input: {
      ...theme.typography.mixInput,
      height: theme.sizes.mixInput,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixInput,
      backgroundColor: theme.colors.soft,
      color: theme.colors.ink,
    },
  });
