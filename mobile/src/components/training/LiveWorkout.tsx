import { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WorkoutScoring } from '@/api/generated';
import type { WodResult } from '@/api/generated';
import { trainingFailure } from '@/api/training';
import { Text } from '@/components/Text';
import { TrainingState } from '@/components/training/TrainingState';
import { Button, Dialog, ProgressSegments } from '@/components/ui';
import { useWorkoutLog } from '@/hooks/useWorkoutLog';
import { useWorkoutLogActions } from '@/hooks/useWorkoutLogActions';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { AreaDisc } from './AreaDisc';
import { IconButton } from './IconButton';
import { Num } from './Num';
import { RoundsStep } from './RoundsStep';
import type { RoundsPhase } from './RoundsStep';
import { StrengthStep } from './StrengthStep';
import { TimedStep } from './TimedStep';
import {
  buildRequest,
  buildSteps,
  circuitRoundsLogged,
  elapsedSince,
  hasLogged,
  rememberDraft,
  restoreLog,
  roundsOf,
  startingValues,
} from './live';
import type { LiveLog, RestoredLog } from './live';
import { FORMAT_KEYS, capMinutes, formatClock, formatMinutes } from './model';
import type { PlannedSession } from './model';
import { useClock } from './useClock';

type LiveWorkoutProps = {
  session: PlannedSession;
  planId: string;
  logId: string;
};

type Seed = RestoredLog & { elapsedSeconds: number };

/**
 * The live workout. It opens on the stored draft: the editable workout is only rendered once the draft has loaded,
 * because every save replaces the whole list and an empty local state would wipe sets logged before a relaunch.
 */
export function LiveWorkout({ session, planId, logId }: LiveWorkoutProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const draft = useWorkoutLog(logId, { fresh: true });
  const [seed, setSeed] = useState<Seed | null>(null);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  // Seeded once, when the first fresh fetch settles; later refetches (a save invalidates the log) must not reseed.
  if (!seed && draft.isSuccess && !draft.isFetching) {
    setSeed({ ...restoreLog(buildSteps(session), draft.data), elapsedSeconds: elapsedSince(draft.data.startedAt) });
  }
  if (seed) return <LiveWorkoutBody session={session} planId={planId} logId={logId} seed={seed} />;
  if (draft.isError) {
    return (
      <TrainingState
        kind="error"
        title={t('training.errors.title')}
        body={t('training.errors.other')}
        onBack={goBack}
        onRetry={() => void draft.refetch()}
      />
    );
  }
  return <TrainingState kind="pending" />;
}

type BodyProps = LiveWorkoutProps & { seed: Seed };

/** One step at a time, saved to the server after every logged set. Pause is local, the screen stays awake, and the log is only completed from the summary so its note can still be saved. */
function LiveWorkoutBody({ session, planId, logId, seed }: BodyProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets.top);
  const router = useRouter();
  const actions = useWorkoutLogActions();
  useKeepAwake();

  const steps = useMemo(() => buildSteps(session), [session]);
  const [stepIndex, setStepIndex] = useState(seed.stepIndex);
  const [log, setLog] = useState<LiveLog>(seed.log);
  const [paused, setPaused] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [roundsPhase, setRoundsPhase] = useState<RoundsPhase>('round');
  const elapsed = useClock(!paused, seed.elapsedSeconds);
  const step = steps[stepIndex];
  useEffect(() => {
    // A restored draft is what the summary adds its note to, as after a normal save.
    if (hasLogged(seed.log)) rememberDraft(logId, buildRequest(steps, seed.log));
  }, [logId, seed, steps]);
  const sessionId = session.id;
  useEffect(() => {
    // Nothing left to log: only the summary was still open. Runs after the draft above is remembered.
    if (seed.allLogged) router.replace({ pathname: '/training/summary/[logId]', params: { logId, planId, sessionId } });
  }, [logId, planId, router, seed, sessionId]);
  const saving = actions.save.isPending;

  const toSummary = () => router.replace({ pathname: '/training/summary/[logId]', params: { logId, planId, sessionId: session.id } });

  const fail = (error: unknown) => {
    const failure = trainingFailure(error);
    Alert.alert(t('training.errors.title'), t(`training.errors.${failure}`));
    if (failure === 'notFound' || failure === 'locked') router.replace('/training');
  };

  /** Saves the whole list, then moves on; a refused save leaves the step as it was. */
  const commit = async (next: LiveLog, finishing: boolean) => {
    try {
      const request = buildRequest(steps, next);
      await actions.save.mutateAsync({ logId, request });
      rememberDraft(logId, request);
      setLog(next);
      if (finishing) toSummary();
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  };

  /** The step is done: save, then show the next step, or the summary after the last one. */
  const advance = async (next: LiveLog): Promise<boolean> => {
    const last = stepIndex + 1 >= steps.length;
    const saved = await commit(next, last);
    if (saved && !last) setStepIndex(stepIndex + 1);
    return saved;
  };

  const logSet = (weightKg: number, amount: number) => {
    if (step?.kind !== 'strength') return;
    const existing = log.sets[step.key] ?? [];
    const sets = [...existing, { weightKg, amount, completedAt: new Date().toISOString() }];
    const next: LiveLog = { ...log, sets: { ...log.sets, [step.key]: sets } };
    const planned = Math.max(1, step.exercise.sets.length);
    if (sets.length >= planned) {
      void advance(next);
    } else {
      void commit(next, false);
    }
  };

  const finishTimed = async (result: WodResult): Promise<boolean> => {
    if (step?.kind !== 'timed' && step?.kind !== 'rounds') return false;
    return advance({ ...log, wod: { ...log.wod, [step.key]: result } });
  };

  /** A Sets circuit's round is done: one set per exercise at the planned values, saved as the round's result. */
  const logRound = async (round: number): Promise<boolean> => {
    if (step?.kind !== 'rounds') return false;
    const sets = { ...log.sets };
    for (const exercise of step.workout.exercises) {
      // Slicing to the round before this one keeps a repeated tap from saving the same round twice.
      const existing = (log.sets[exercise.id] ?? []).slice(0, round - 1);
      const values = startingValues(exercise, round - 1, existing[existing.length - 1]);
      sets[exercise.id] = [...existing, { ...values, completedAt: new Date().toISOString() }];
    }
    const next: LiveLog = { ...log, sets };
    return round >= roundsOf(step.workout) ? advance(next) : commit(next, false);
  };

  const endWorkout = async () => {
    setConfirmEnd(false);
    if (hasLogged(log)) {
      toSummary();
      return;
    }
    try {
      await actions.abandon.mutateAsync(logId);
      router.back();
    } catch (error) {
      fail(error);
    }
  };

  if (!step) {
    return null;
  }
  if (seed.allLogged) return <TrainingState kind="pending" />;
  const next = steps[stepIndex + 1];
  const nextName = next ? (next.kind === 'strength' ? next.exercise.name : next.workout.name) : undefined;

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <IconButton symbol="xmark" label={t('training.live.end')} onPress={() => setConfirmEnd(true)} />
        {step.kind === 'timed' || step.kind === 'rounds' ? (
          <View style={styles.center}>
            <AreaDisc />
            <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
              {step.kind === 'rounds' ? roundsLabel(step.workout, roundsPhase, t) : timedLabel(step.workout, t)}
            </Text>
          </View>
        ) : (
          <Num size="clock">{formatClock(elapsed)}</Num>
        )}
        {step.kind === 'rounds' && roundsPhase === 'score' ? (
          <View style={styles.spacer} />
        ) : (
          <IconButton
            symbol={paused ? 'play.fill' : 'pause.fill'}
            label={paused ? t('training.live.resume') : t('training.live.pause')}
            onPress={() => setPaused(!paused)}
          />
        )}
      </View>
      {step.kind === 'strength' ? (
        <View style={styles.progress}>
          <ProgressSegments total={steps.length} filled={stepIndex + 1} />
        </View>
      ) : null}
      {step.kind === 'strength' ? (
        <StrengthStep
          key={step.key}
          step={step}
          position={stepIndex + 1}
          total={steps.length}
          logged={log.sets[step.key] ?? []}
          nextName={nextName}
          saving={saving}
          onLogSet={logSet}
        />
      ) : step.kind === 'rounds' ? (
        <RoundsStep
          key={step.key}
          step={step}
          paused={paused}
          saving={saving}
          doneRounds={step.scoring === WorkoutScoring.Sets ? circuitRoundsLogged(step, log) : 0}
          onLogRound={logRound}
          onFinish={finishTimed}
          onPhase={setRoundsPhase}
        />
      ) : (
        <TimedStep key={step.key} workout={step.workout} paused={paused} saving={saving} onFinish={finishTimed} />
      )}

      <Dialog
        visible={confirmEnd}
        title={t('training.live.endTitle')}
        message={hasLogged(log) ? t('training.live.endLogged') : t('training.live.endNothing')}
        onClose={() => setConfirmEnd(false)}
      >
        <Button label={t('training.live.endConfirm')} onPress={() => void endWorkout()} />
        <Button variant="soft" label={t('training.live.keepGoing')} onPress={() => setConfirmEnd(false)} />
      </Dialog>
    </View>
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** The header of the rounds view: name and cap, or only the name while resting and on the score board. */
function roundsLabel(workout: PlannedSession['workouts'][number], phase: RoundsPhase, t: Translate): string {
  const minutes = capMinutes(workout.config);
  return phase === 'round' && minutes !== undefined ? t('training.live.nameCap', { name: workout.name, minutes }) : workout.name;
}

function timedLabel(workout: PlannedSession['workouts'][number], t: (key: string, options?: Record<string, unknown>) => string): string {
  const name = t(`training.format.${FORMAT_KEYS[workout.format]}`);
  const minutes = formatMinutes(workout.format, workout.config);
  return minutes === undefined ? name : t('training.format.withMinutes', { name, minutes });
}

const makeStyles = (theme: Theme, topInset: number) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.ground,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      paddingTop: topInset + theme.spacing.headerTop,
      paddingBottom: theme.spacing.md,
      paddingHorizontal: theme.spacing.xl,
    },
    center: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    spacer: {
      width: theme.sizes.mixButton,
    },
    progress: {
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: theme.spacing.xs,
    },
  });
