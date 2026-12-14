import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, ProgressSegments, StepDot } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FooterBar } from './FooterBar';
import { Num } from './Num';
import { exerciseTarget, formatClock } from './model';
import type { PlannedExercise } from './model';
import { useClock } from './useClock';

type ExerciseRowsProps = {
  exercises: PlannedExercise[];
  title?: string;
  /** Exercise ids shown ticked. Rows are only tappable when `onToggle` is given. */
  ticked?: ReadonlySet<string>;
  onToggle?: (exerciseId: string) => void;
};

/** The exercises of one round, each with its target amount (boards `WorkoutRounds` and `WorkoutRoundRest`). */
export function ExerciseRows({ exercises, title, ticked, onToggle }: ExerciseRowsProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.card}>
      {title ? (
        <Text variant="mixSectionLabel" color="mu" style={styles.cardTitle}>
          {title}
        </Text>
      ) : null}
      {exercises.map((exercise, index) => {
        const isTicked = ticked?.has(exercise.id) ?? false;
        return (
          <Pressable
            key={exercise.id}
            disabled={!onToggle}
            accessibilityRole={onToggle ? 'checkbox' : undefined}
            accessibilityState={onToggle ? { checked: isTicked } : undefined}
            onPress={() => onToggle?.(exercise.id)}
            style={[styles.row, index > 0 && styles.divider]}
          >
            <StepDot state={isTicked ? 'done' : 'todo'} />
            <Num size="rowNumber" style={styles.amount}>
              {exerciseTarget(exercise)}
            </Num>
            <Text variant="mixDlSmall" color={isTicked ? 'mu' : 'ink'} numberOfLines={2} style={styles.name}>
              {exercise.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type RoundRestProps = {
  exercises: PlannedExercise[];
  /** The round just finished (1-based) and the number of rounds. */
  completedRound: number;
  rounds: number;
  restSeconds: number;
  paused: boolean;
  /** Called once, when the countdown ends or Skip rest is pressed. */
  onDone: () => void;
};

/** The rest between two rounds: a countdown, the progress and what comes next (board `WorkoutRoundRest`). */
export function RoundRest({ exercises, completedRound, rounds, restSeconds, paused, onDone }: RoundRestProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const elapsed = useClock(!paused);
  const remaining = Math.max(0, restSeconds - elapsed);
  const finished = useRef(false);

  const done = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };

  useEffect(() => {
    if (remaining === 0) done();
    // `done` only reads a ref and the stable callback; the countdown is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.clock} accessibilityRole="timer">
          <Text variant="mixSectionLabel" color="mu">
            {t('training.live.rest')}
          </Text>
          <Num size="timer">{formatClock(remaining)}</Num>
          <Text variant="mixSectionLabel" color="mu">
            {t('training.live.roundOfDone', { current: completedRound, total: rounds })}
          </Text>
        </View>
        <ProgressSegments total={rounds} filled={completedRound} />
        <ExerciseRows exercises={exercises} title={t('training.live.roundNext', { round: completedRound + 1 })} />
      </ScrollView>
      <FooterBar>
        <Button size="full" variant="outlined" label={t('training.live.skipRest')} onPress={done} />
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
      paddingTop: theme.spacing.xl,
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
    cardTitle: {
      paddingVertical: theme.spacing.sm,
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
