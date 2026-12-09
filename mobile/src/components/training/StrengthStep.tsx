import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Stepper, StepDots } from '@/components/ui';
import type { StepState } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { AreaDisc } from './AreaDisc';
import { FooterBar } from './FooterBar';
import { Num } from './Num';
import { STEP_SIZE, plannedSetAt, setCountOf, startingValues } from './live';
import type { LiveStep, LoggedSet } from './live';
import { formatClock } from './model';

type StrengthStepProps = {
  step: Extract<LiveStep, { kind: 'strength' }>;
  /** 1-based position of the step and the number of steps. */
  position: number;
  total: number;
  logged: LoggedSet[];
  /** Name of what comes after this exercise, or undefined on the last one. */
  nextName: string | undefined;
  saving: boolean;
  onLogSet: (weightKg: number, amount: number) => void;
};

const round = (value: number): number => Math.round(value * 100) / 100;

/** One exercise, one set at a time: weight and reps steppers and the Log set button (board `Workout`). */
export function StrengthStep({ step, position, total, logged, nextName, saving, onLogSet }: StrengthStepProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const { exercise } = step;
  const setCount = Math.max(setCountOf(exercise), logged.length + 1);
  const setIndex = logged.length;
  const start = startingValues(exercise, setIndex, logged[logged.length - 1]);
  // Reset to the plan's numbers for each new set; the key below remounts nothing, so state is re-seeded by index.
  const [draft, setDraft] = useState({ index: setIndex, ...start });
  const current = draft.index === setIndex ? draft : { index: setIndex, ...start };
  const update = (patch: Partial<{ weightKg: number; amount: number }>) => setDraft({ ...current, ...patch });

  const dots: StepState[] = Array.from({ length: setCount }, (_, index) => (index < setIndex ? 'done' : 'todo'));
  const rest = plannedSetAt(exercise, setIndex)?.restSeconds ?? exercise.restSeconds;
  const unit = t(`training.live.measure.${exercise.measure}`);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <View style={styles.caption}>
            <AreaDisc />
            <Text variant="mixSectionLabel" color="mu">
              {t('training.live.position', { current: position, total })}
            </Text>
          </View>
          <Num title size="exerciseTitle" numberOfLines={3}>
            {exercise.name}
          </Num>
        </View>

        <View style={styles.setRow}>
          <View style={styles.setCount}>
            <Text variant="mixSectionLabel" color="mu">
              {t('training.live.set')}
            </Text>
            <Num size="heroNumber">{String(setIndex + 1)}</Num>
            <Text variant="mixSectionLabel" color="mu">
              {`/ ${setCount}`}
            </Text>
          </View>
          <StepDots steps={dots} />
        </View>

        <Stepper
          value={current.weightKg}
          unit={t('training.live.kg')}
          canDecrement={current.weightKg > 0}
          onDecrement={() => update({ weightKg: Math.max(0, round(current.weightKg - STEP_SIZE.weight)) })}
          onIncrement={() => update({ weightKg: round(current.weightKg + STEP_SIZE.weight) })}
        />
        <Stepper
          value={current.amount}
          unit={unit}
          canDecrement={current.amount > 0}
          onDecrement={() => update({ amount: Math.max(0, current.amount - STEP_SIZE[exercise.measure]) })}
          onIncrement={() => update({ amount: current.amount + STEP_SIZE[exercise.measure] })}
        />
      </ScrollView>
      <FooterBar>
        <View style={styles.next}>
          <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.nextText}>
            {nextName ? t('training.live.next', { name: nextName }) : t('training.live.lastExercise')}
          </Text>
          {rest ? (
            <View style={styles.rest}>
              <SymbolView name="clock" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
              <Num size="clock">{formatClock(rest)}</Num>
            </View>
          ) : null}
        </View>
        <Button size="full" label={t('training.live.logSet')} disabled={saving} onPress={() => onLogSet(current.weightKg, current.amount)} />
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
    head: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.xs,
      paddingHorizontal: theme.spacing.xxs,
    },
    caption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    setRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.xxs,
    },
    setCount: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    next: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.snug,
    },
    nextText: {
      flex: 1,
    },
    rest: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.snug,
    },
  });
