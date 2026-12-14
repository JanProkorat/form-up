import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { WorkoutFormat, WorkoutScoring } from '@/api/generated';
import type { WodResult } from '@/api/generated';
import { Text } from '@/components/Text';
import { Button, Stepper } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FooterBar } from './FooterBar';
import { Num } from './Num';
import { ScoreStep } from './ScoreStep';
import { STEP_SIZE, scoresAtCap, scoresOnFinish } from './live';
import { exerciseTarget, formatClock } from './model';
import type { PlannedWorkout } from './model';
import { useClock } from './useClock';

type TimedStepProps = {
  workout: PlannedWorkout;
  paused: boolean;
  saving: boolean;
  onFinish: (result: WodResult) => void;
};

type Face = { time: string; caption: string; detail?: string };

/** What the big clock shows for each format, from the seconds elapsed on this step. */
function faceOf(workout: PlannedWorkout, elapsed: number, t: (key: string, options?: Record<string, unknown>) => string): Face {
  const config = workout.config ?? {};
  switch (workout.format) {
    case WorkoutFormat.AMRAP:
      return { time: formatClock((config.timeCapSeconds ?? 0) - elapsed), caption: t('training.live.left') };
    case WorkoutFormat.EMOM: {
      const interval = config.intervalSeconds ?? 60;
      const rounds = config.totalRounds ?? 1;
      const round = Math.min(rounds, Math.floor(elapsed / interval) + 1);
      const over = elapsed >= interval * rounds;
      return {
        time: formatClock(over ? 0 : interval - (elapsed % interval)),
        caption: t('training.live.round', { current: round, total: rounds }),
      };
    }
    case WorkoutFormat.Tabata: {
      const work = config.workSeconds ?? 20;
      const rest = config.restSeconds ?? 10;
      const rounds = config.totalRounds ?? 1;
      const cycle = work + rest;
      const round = Math.min(rounds, Math.floor(elapsed / cycle) + 1);
      const over = elapsed >= cycle * rounds;
      const inWork = elapsed % cycle < work;
      return {
        time: formatClock(over ? 0 : inWork ? work - (elapsed % cycle) : cycle - (elapsed % cycle)),
        caption: over ? t('training.live.done') : inWork ? t('training.live.work') : t('training.live.rest'),
        detail: t('training.live.round', { current: round, total: rounds }),
      };
    }
    default:
      return {
        time: formatClock(elapsed),
        caption: t('training.live.elapsed'),
        detail: config.timeCapSeconds ? t('training.live.cap', { time: formatClock(config.timeCapSeconds) }) : undefined,
      };
  }
}

/** The round the clock is in now, used as the result of an EMOM. */
function emomRound(workout: PlannedWorkout, elapsed: number): number {
  const interval = workout.config?.intervalSeconds ?? 60;
  return Math.min(workout.config?.totalRounds ?? 1, Math.floor(elapsed / interval) + 1);
}

/** A timed workout: a clock for its format, a rounds counter where rounds are counted, and Finish (board `WorkoutAmrap`). */
export function TimedStep({ workout, paused, saving, onFinish }: TimedStepProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const [running, setRunning] = useState(true);
  const elapsed = useClock(!paused && running);
  const [rounds, setRounds] = useState(0);
  const [scoreOpen, setScoreOpen] = useState(false);
  const scoring = workout.config?.scoring ?? undefined;
  const cap = workout.config?.timeCapSeconds ?? undefined;
  // For time with a cap: reaching it opens the score board (rounds + extra reps) instead of a bare time.
  const capHit =
    workout.format === WorkoutFormat.ForTime &&
    scoring !== WorkoutScoring.None &&
    scoring !== WorkoutScoring.RepsPerRound &&
    cap !== undefined &&
    elapsed >= cap &&
    scoresAtCap(workout, scoring);
  const showScore = scoreOpen || capHit;
  if (running === showScore) setRunning(!showScore);
  const roundCount = Math.max(1, workout.config?.totalRounds ?? 1);
  // Reps per round entry has no board; it is built from the same steppers as the rounds counter.
  const [repsByRound, setRepsByRound] = useState<number[]>(() => Array.from({ length: roundCount }, () => 0));
  const face = faceOf(workout, elapsed, t);
  const perRound = scoring === WorkoutScoring.RepsPerRound;
  const counts =
    (workout.format === WorkoutFormat.AMRAP || workout.format === WorkoutFormat.Tabata) &&
    scoring !== WorkoutScoring.None &&
    !perRound;

  const finish = () => {
    if (scoring === WorkoutScoring.None) onFinish({});
    else if (scoresOnFinish(workout)) setScoreOpen(true);
    else if (scoring === WorkoutScoring.Time) onFinish({ totalTimeSeconds: elapsed });
    else if (perRound) onFinish({ roundsCompleted: repsByRound.filter((reps) => reps > 0).length, repsByRound });
    else if (workout.format === WorkoutFormat.ForTime) onFinish({ totalTimeSeconds: elapsed });
    else if (workout.format === WorkoutFormat.EMOM) onFinish({ roundsCompleted: emomRound(workout, elapsed) });
    else onFinish({ roundsCompleted: rounds });
  };

  const setReps = (index: number, reps: number) =>
    setRepsByRound((current) => current.map((value, at) => (at === index ? Math.max(0, reps) : value)));

  if (showScore) {
    return (
      <ScoreStep
        capSeconds={capHit && cap !== undefined ? cap : elapsed}
        initialRounds={0}
        saving={saving}
        reason={capHit ? 'cap' : 'finished'}
        timeScored={capHit && (scoring ?? WorkoutScoring.Time) === WorkoutScoring.Time}
        onSave={onFinish}
      />
    );
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.clock} accessibilityRole="timer">
          <Num size="timer">{face.time}</Num>
          <Text variant="mixSectionLabel" color="mu">
            {face.caption}
          </Text>
          {face.detail ? (
            <Text variant="mixSectionLabel" color="mu">
              {face.detail}
            </Text>
          ) : null}
        </View>
        {counts ? (
          <Stepper
            value={rounds}
            unit={t('training.live.rounds')}
            canDecrement={rounds > 0}
            onDecrement={() => setRounds(Math.max(0, rounds - 1))}
            onIncrement={() => setRounds(rounds + 1)}
          />
        ) : null}
        {perRound
          ? repsByRound.map((reps, index) => (
              <Stepper
                key={index}
                value={reps}
                unit={t('training.live.repsInRound', { round: index + 1 })}
                canDecrement={reps > 0}
                onDecrement={() => setReps(index, reps - STEP_SIZE.reps)}
                onIncrement={() => setReps(index, reps + STEP_SIZE.reps)}
              />
            ))
          : null}
        {workout.exercises.length > 0 ? (
          <View style={styles.card} accessibilityLabel={t('training.live.eachRound')}>
            {workout.exercises.map((exercise, index) => (
              <View key={exercise.id} style={[styles.row, index > 0 && styles.divider]}>
                <Num size="rowNumber" style={styles.amount}>
                  {exerciseTarget(exercise)}
                </Num>
                <Text variant="mixDlSmall" numberOfLines={2} style={styles.name}>
                  {exercise.name}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {workout.notes ? (
          <Text variant="mixBody" color="mu">
            {workout.notes}
          </Text>
        ) : null}
      </ScrollView>
      <FooterBar>
        <Button size="full" label={t('training.live.finish')} disabled={saving} onPress={finish} />
      </FooterBar>
    </>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: theme.spacing.xl,
    },
    clock: {
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingTop: theme.spacing.huge,
      paddingBottom: theme.spacing.xs,
    },
    card: {
      paddingVertical: theme.spacing.md,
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
    amount: {
      minWidth: theme.sizes.mixButton - theme.spacing.xxs,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
  });
