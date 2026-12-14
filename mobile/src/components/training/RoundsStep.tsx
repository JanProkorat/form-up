import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { WorkoutFormat, WorkoutScoring } from '@/api/generated';
import type { WodResult } from '@/api/generated';
import { Text } from '@/components/Text';
import { Button, StepDots } from '@/components/ui';
import type { StepState } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FooterBar } from './FooterBar';
import { Num } from './Num';
import { ExerciseRows, RoundRest } from './RoundRest';
import { ScoreStep } from './ScoreStep';
import { roundsOf, scoresAtCap } from './live';
import type { LiveStep } from './live';
import { formatClock } from './model';
import { useClock } from './useClock';

export type RoundsPhase = 'round' | 'rest' | 'score' | 'retry';

type RoundsStepProps = {
  step: Extract<LiveStep, { kind: 'rounds' }>;
  paused: boolean;
  saving: boolean;
  /** Rounds already stored (Sets circuits restore from the stored set count). */
  doneRounds: number;
  /** Sets circuits: saves one set per exercise for the round; resolves false when refused. */
  onLogRound: (round: number) => Promise<boolean>;
  /** The result of the workout; resolves false when the save was refused. */
  onFinish: (result: WodResult) => Promise<boolean>;
  /** Tells the header which screen is showing. */
  onPhase: (phase: RoundsPhase) => void;
};

/** A circuit run round by round: clock, round dots, the round's exercises and Round N done (board `WorkoutRounds`). */
export function RoundsStep({ step, paused, saving, doneRounds, onLogRound, onFinish, onPhase }: RoundsStepProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const { workout, scoring } = step;
  const rounds = roundsOf(workout);
  const cap = workout.config?.timeCapSeconds ?? undefined;
  const rest = workout.config?.restBetweenRoundsSeconds ?? undefined;

  const [done, setDone] = useState(Math.min(doneRounds, rounds - 1));
  const [storedPhase, setPhase] = useState<RoundsPhase>('round');
  const [unsaved, setUnsaved] = useState<WodResult | undefined>(undefined);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const settled = useRef(false);
  const [running, setRunning] = useState(true);
  const elapsed = useClock(!paused && running);
  const capHit = cap !== undefined && elapsed >= cap && scoring !== WorkoutScoring.Sets;
  // Reaching the cap with rounds-and-reps scoring opens the score board, whatever the circuit was showing.
  const capScores = scoresAtCap(workout, scoring);
  const phase: RoundsPhase = capHit && capScores && storedPhase !== 'retry' ? 'score' : storedPhase;
  const clockRuns = phase === 'round' || phase === 'rest';
  if (running !== clockRuns) setRunning(clockRuns);

  useEffect(() => onPhase(phase), [phase, onPhase]);

  /** Saves the final result; a refused save keeps the score board (or offers a retry) and the entered values. */
  const saveResult = async (result: WodResult, from: RoundsPhase) => {
    setUnsaved(result);
    const saved = await onFinish(result);
    if (!saved) setPhase(from === 'score' ? 'score' : 'retry');
  };

  // The cap ends the workout; what is recorded depends on the scoring. Sets circuits ignore it.
  useEffect(() => {
    if (cap === undefined || !capHit || settled.current || capScores) return;
    settled.current = true;
    void saveResult(scoring === WorkoutScoring.Time ? { totalTimeSeconds: cap, roundsCompleted: done } : {}, 'round');
    // Runs once, when the cap is hit; `saveResult` and `done` are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capHit]);

  const finishRound = async () => {
    const round = done + 1;
    if (scoring === WorkoutScoring.Sets) {
      if (!(await onLogRound(round))) return;
    } else if (round >= rounds) {
      settled.current = true;
      const timed = scoring === WorkoutScoring.Time || scoring === WorkoutScoring.RoundsAndReps;
      await saveResult(timed ? { totalTimeSeconds: elapsed } : {}, 'round');
      return;
    }
    if (round >= rounds) return;
    setDone(round);
    setTicked(new Set());
    if (rest) setPhase('rest');
  };

  const toggle = (exerciseId: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(exerciseId)) next.add(exerciseId);
      return next;
    });

  if (phase === 'score') {
    return (
      <ScoreStep
        capSeconds={cap ?? elapsed}
        initialRounds={done}
        saving={saving}
        reason="cap"
        timeScored={workout.format === WorkoutFormat.ForTime && scoring === WorkoutScoring.Time}
        onSave={(result) => void saveResult(result, 'score')}
      />
    );
  }
  if (phase === 'rest' && rest) {
    return (
      <RoundRest
        exercises={workout.exercises}
        completedRound={done}
        rounds={rounds}
        restSeconds={rest}
        paused={paused}
        onDone={() => setPhase('round')}
      />
    );
  }

  const dots: StepState[] = Array.from({ length: rounds }, (_, index) => (index < done ? 'done' : index === done ? 'now' : 'todo'));
  const record = t(
    {
      [WorkoutScoring.Sets]: 'training.live.recordSets',
      [WorkoutScoring.Time]: 'training.live.recordTime',
      [WorkoutScoring.RoundsAndReps]: 'training.live.recordRoundsAndReps',
      [WorkoutScoring.RepsPerRound]: 'training.live.recordNone',
      [WorkoutScoring.None]: 'training.live.recordNone',
    }[scoring],
  );
  const restLine = rest ? t('training.live.restBetween', { time: formatClock(rest) }) : t('training.live.noRest');

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.clock} accessibilityRole="timer">
          <Num size="timer">{formatClock(elapsed)}</Num>
          {cap ? (
            <Text variant="mixSectionLabel" color="mu">
              {t('training.live.ofCap', { time: formatClock(cap) })}
            </Text>
          ) : null}
        </View>
        <View style={styles.roundRow}>
          <View style={styles.roundCount}>
            <Text variant="mixSectionLabel" color="mu">
              {t('training.live.roundWord')}
            </Text>
            <Num size="heroNumber">{String(done + 1)}</Num>
            <Text variant="mixSectionLabel" color="mu">
              {`/ ${rounds}`}
            </Text>
          </View>
          <StepDots steps={dots} />
        </View>
        <ExerciseRows exercises={workout.exercises} ticked={ticked} onToggle={toggle} />
      </ScrollView>
      <FooterBar>
        <Text variant="mixSectionLabel" color="mu" style={styles.footLine}>
          {`${record} · ${restLine}`}
        </Text>
        {phase === 'retry' && unsaved ? (
          <Button size="full" label={t('training.live.saveResult')} disabled={saving} onPress={() => void saveResult(unsaved, 'retry')} />
        ) : (
          <Button size="full" label={t('training.live.roundDone', { round: done + 1 })} disabled={saving} onPress={() => void finishRound()} />
        )}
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
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.xs,
    },
    roundRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.xxs,
    },
    roundCount: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    footLine: {
      paddingHorizontal: theme.spacing.snug,
    },
  });
