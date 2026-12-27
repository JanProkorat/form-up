import { Alert, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { AreaDisc } from '@/components/training/AreaDisc';
import { FooterBar } from '@/components/training/FooterBar';
import { HeroCard } from '@/components/training/HeroCard';
import { Num } from '@/components/training/Num';
import { SessionRows } from '@/components/training/SessionRows';
import { exerciseCount, isPlanReadOnly, sessionKind } from '@/components/training/model';
import { sessionGate } from '@/components/training/sessionGate';
import { useSessionTarget } from '@/components/training/useSessionTarget';
import { useTrainerName } from '@/components/training/useTrainerName';
import { fetchWorkoutLog, trainingFailure } from '@/api/training';
import { useWorkoutLogActions } from '@/hooks/useWorkoutLogActions';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** One planned session: what is in it, and the button that starts the live workout. */
export default function SessionDetailScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const target = useSessionTarget();
  const trainer = useTrainerName();
  const actions = useWorkoutLogActions();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  const gate = sessionGate(target, t, goBack);
  if (gate || !target.session || !target.planId || !target.sessionId) return gate;

  const { session, planId, sessionId } = target;
  const readOnly = isPlanReadOnly(target.runsUntil);
  const busy = actions.start.isPending || actions.live.isPending;
  const kind = t(`training.kind.${sessionKind(session)}`);
  const weekday = session.dayOfWeek ? t(`today.areaBlocks.weekday.${session.dayOfWeek}`) : '';
  const caption = [weekday, kind, trainer].filter(Boolean).join(' · ');

  const start = async () => {
    let emptyLogId: string | undefined;
    try {
      const started = await actions.start.mutateAsync({ planId, sessionId });
      const logId = started.logId;
      if (!logId) throw new Error('The server returned no log id.');
      // Starting is idempotent: a session already finished today answers with its finished log, which has no lock to take.
      const existing = await fetchWorkoutLog(logId);
      if (existing.isCompleted) {
        router.push({ pathname: '/training/summary/[logId]', params: { logId, planId, sessionId } });
        return;
      }
      if (!existing.exercises?.length && !existing.wodResult) emptyLogId = logId;
      await actions.live.mutateAsync(logId);
      router.push({ pathname: '/training/workout/[sessionId]', params: { sessionId, planId, logId } });
    } catch (error) {
      if (emptyLogId) {
        // Going live can fail after the server took the lock: release it, unless something is already logged.
        await actions.abandon.mutateAsync(emptyLogId).catch(() => undefined);
      }
      Alert.alert(t('training.errors.title'), t(`training.errors.${trainingFailure(error)}`));
    }
  };

  return (
    <View style={styles.root}>
      <Screen scroll gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} bottomInset={theme.spacing.xl} contentStyle={styles.content}>
        <MixHeader title={session.name} backLabel={t('training.back')} onBack={goBack} />
        <HeroCard>
          <View style={styles.head}>
            <AreaDisc />
            <Text variant="mixSectionLabel" color="mu" style={styles.caption}>
              {caption}
            </Text>
          </View>
          <View style={styles.figures}>
            {session.durationMinutes ? (
              <>
                <Num size="heroNumber">{String(session.durationMinutes)}</Num>
                <Text variant="mixSectionLabel" color="mu">
                  {t('training.units.min')}
                </Text>
              </>
            ) : null}
            <Num size="heroNumber" style={session.durationMinutes ? styles.gap : undefined}>
              {String(exerciseCount(session))}
            </Num>
            <Text variant="mixSectionLabel" color="mu">
              {t('training.units.exercises', { count: exerciseCount(session) })}
            </Text>
          </View>
        </HeroCard>

        {session.notes ? (
          <Text variant="mixBody" color="mu" style={styles.notes}>
            {session.notes}
          </Text>
        ) : null}
        {readOnly ? (
          <Text variant="mixSubStrong" color="mu" style={styles.notes}>
            {t('training.session.readOnly')}
          </Text>
        ) : null}
        {session.done ? (
          <View style={styles.done} accessible accessibilityLabel={t('common.stepDone')}>
            <SymbolView name="checkmark" weight="bold" tintColor={theme.colors.done} size={theme.sizes.mixChevron} />
            <Text variant="mixSubStrong" color="done">
              {t('common.stepDone')}
            </Text>
          </View>
        ) : null}

        <SessionRows session={session} />
      </Screen>
      {readOnly || session.done ? null : (
        <FooterBar>
          <Button
            size="full"
            label={t('training.session.start')}
            disabled={busy}
            onPress={() => void start()}
            icon={<SymbolView name="play.fill" weight="bold" tintColor={theme.colors.onAct} size={theme.sizes.mixChevron} />}
          />
        </FooterBar>
      )}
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
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    caption: {
      flex: 1,
    },
    figures: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    gap: {
      marginLeft: theme.spacing.sm,
    },
    notes: {
      paddingHorizontal: theme.spacing.xxs,
    },
    done: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.snug,
      paddingHorizontal: theme.spacing.xxs,
    },
  });
