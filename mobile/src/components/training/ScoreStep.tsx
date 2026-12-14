import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { WodResult } from '@/api/generated';
import { Text } from '@/components/Text';
import { Button, Stepper } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FooterBar } from './FooterBar';
import { Num } from './Num';
import { STEP_SIZE } from './live';
import { formatClock } from './model';

type ScoreStepProps = {
  capSeconds: number;
  /** Rounds finished when the cap hit; the stepper starts here. */
  initialRounds: number;
  saving: boolean;
  /** Why the board opened: the time cap ran out, or the client tapped Finish before it. */
  reason: 'cap' | 'finished';
  /** True when the workout is scored by time, so finishing before the cap saves the time itself. */
  timeScored: boolean;
  /** Resolves false when the save was refused; the entered values stay either way. */
  onSave: (result: WodResult) => void;
};

/**
 * Asks how far the client got and saves it (board `WorkoutScore`). Opens when the cap is reached, or when a
 * For time workout scored by rounds + reps is finished before the cap.
 */
export function ScoreStep({ capSeconds, initialRounds, saving, reason, timeScored, onSave }: ScoreStepProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const [rounds, setRounds] = useState(initialRounds);
  const [extraReps, setExtraReps] = useState(0);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.clock}>
          <Num size="timer">{formatClock(capSeconds)}</Num>
          <Num title size="doneTitle">
            {t(reason === 'cap' ? 'training.live.timesUp' : 'training.live.finishedEarly')}
          </Num>
          <Text variant="mixSectionLabel" color="mu">
            {t('training.live.howFar')}
          </Text>
        </View>
        <Stepper
          value={rounds}
          unit={t('training.live.roundsLabel')}
          canDecrement={rounds > 0}
          onDecrement={() => setRounds(Math.max(0, rounds - STEP_SIZE.reps))}
          onIncrement={() => setRounds(rounds + STEP_SIZE.reps)}
        />
        <Stepper
          value={extraReps}
          unit={t('training.live.extraReps')}
          canDecrement={extraReps > 0}
          onDecrement={() => setExtraReps(Math.max(0, extraReps - STEP_SIZE.reps))}
          onIncrement={() => setExtraReps(extraReps + STEP_SIZE.reps)}
        />
        {timeScored ? (
          <Text variant="mixSectionLabel" color="mu" style={styles.hint}>
            {t('training.live.scoreHint')}
          </Text>
        ) : null}
      </ScrollView>
      <FooterBar>
        <Button
          size="full"
          label={t('training.live.saveResult')}
          disabled={saving}
          onPress={() => onSave({ roundsCompleted: rounds, extraReps })}
        />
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
    hint: {
      textAlign: 'center',
      paddingHorizontal: theme.spacing.xl,
    },
  });
