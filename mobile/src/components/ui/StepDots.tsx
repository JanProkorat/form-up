import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** `done` ticked red, `part` half red, `todo` muted ring, `now` red ring with a red core. */
export type StepState = 'done' | 'part' | 'todo' | 'now';

export type StepDotProps = {
  state: StepState;
  /** Dot diameter; defaults to the 28px board size. */
  size?: number;
};

/** One round status dot (board `.sd` and `.tli.now`). Red here means done or progress, never an action. */
export function StepDot({ state, size }: StepDotProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const diameter = size ?? theme.sizes.mixStatusDot;
  const round = { width: diameter, height: diameter, borderRadius: diameter / 2 };
  const label = {
    done: t('common.stepDone'),
    part: t('common.stepPartial'),
    todo: t('common.stepTodo'),
    now: t('common.stepCurrent'),
  }[state];

  return (
    <View accessible accessibilityLabel={label} style={[styles.dot, round, stateStyle(styles, state)]}>
      {state === 'done' ? (
        <SymbolView
          name="checkmark"
          weight="bold"
          tintColor={theme.colors.onAccent}
          size={theme.sizes.mixStatusDotGlyph}
        />
      ) : null}
      {state === 'part' ? <View style={[styles.half, { height: diameter }]} /> : null}
      {state === 'now' ? <View style={styles.core} /> : null}
    </View>
  );
}

const stateStyle = (styles: ReturnType<typeof makeStyles>, state: StepState) => {
  switch (state) {
    case 'done':
      return styles.done;
    case 'part':
      return styles.part;
    case 'todo':
      return styles.todo;
    case 'now':
      return styles.now;
  }
};

export type StepDotsProps = {
  steps: StepState[];
};

/** A row of step dots. */
export function StepDots({ steps }: StepDotsProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {steps.map((state, index) => (
        <StepDot key={index} state={state} />
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    dot: {
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    done: {
      backgroundColor: theme.colors.done,
    },
    part: {
      borderWidth: theme.sizes.mixStatusRing,
      borderColor: theme.colors.done,
      alignItems: 'flex-end',
    },
    half: {
      width: '50%',
      backgroundColor: theme.colors.done,
    },
    todo: {
      borderWidth: theme.sizes.mixStatusRing,
      borderColor: theme.colors.mu,
      opacity: theme.opacity.mixTodo,
    },
    now: {
      borderWidth: theme.sizes.mixStepNowRing,
      borderColor: theme.colors.done,
    },
    core: {
      width: theme.sizes.mixStepNowCore,
      height: theme.sizes.mixStepNowCore,
      borderRadius: theme.sizes.mixStepNowCore / 2,
      backgroundColor: theme.colors.done,
    },
  });
