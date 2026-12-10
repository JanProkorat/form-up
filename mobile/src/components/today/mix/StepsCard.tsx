import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, SectionLabel, StepDot } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type MixStep = {
  key: string;
  title: string;
  /** `done` ticked, `now` the current step, `todo` still ahead. */
  state: 'done' | 'now' | 'todo';
  /** Small caps note on the right, such as a weekday. */
  meta?: string;
  /** Pill on the right instead of the note; the current step's call to action. */
  tag?: string;
  onPress?: () => void;
};

type StepsCardProps = {
  /** Draws the steps without the card around them, for use inside another card. */
  bare?: boolean;
  /** Shorter rows (board `.tl.cmp`). */
  compact?: boolean;
  label?: string;
  steps: readonly MixStep[];
};

/** A vertical list of steps joined by a line that is red between finished steps (board `.tl`). */
export function StepsCard({ label, steps, bare = false, compact = false }: StepsCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme, compact);

  const body = (
    <>
      {label ? <SectionLabel>{label}</SectionLabel> : null}
      <View>
        {steps.map((step, index) => {
          const previous = steps[index - 1];
          const first = index === 0;
          const last = index === steps.length - 1;
          const content = (
            <>
              <View style={styles.rail}>
                <View style={[styles.line, first && styles.lineHidden, previous?.state === 'done' && styles.lineDone]} />
                <StepDot state={step.state} />
                <View style={[styles.line, last && styles.lineHidden, step.state === 'done' && styles.lineDone]} />
              </View>
              <Text
                variant="mixDlSmall"
                color={step.state === 'now' ? 'ink' : 'mu'}
                numberOfLines={2}
                style={styles.title}
              >
                {step.title}
              </Text>
              {step.tag ? (
                <View style={styles.tag}>
                  <Text variant="mixNowTag" color="rI">
                    {step.tag}
                  </Text>
                </View>
              ) : step.meta ? (
                <Text variant="mixSectionLabel" color="mu">
                  {step.meta}
                </Text>
              ) : null}
            </>
          );
          return step.onPress ? (
            <Pressable
              key={step.key}
              accessibilityRole="button"
              accessibilityLabel={step.tag ? `${step.title}, ${step.tag}` : step.title}
              onPress={step.onPress}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              {content}
            </Pressable>
          ) : (
            <View key={step.key} style={styles.row}>
              {content}
            </View>
          );
        })}
      </View>
    </>
  );

  return bare ? (
    <View>{body}</View>
  ) : (
    <Card padded style={styles.card}>
      {body}
    </Card>
  );
}

const makeStyles = (theme: Theme, compact: boolean) =>
  StyleSheet.create({
    card: {
      paddingHorizontal: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: compact ? theme.sizes.stepRowCompact : theme.sizes.mixRow,
    },
    rail: {
      alignSelf: 'stretch',
      alignItems: 'center',
      width: theme.sizes.mixStatusDot,
    },
    line: {
      flex: 1,
      width: theme.sizes.stepLine,
      minHeight: theme.spacing.snug,
      backgroundColor: theme.colors.line,
    },
    lineHidden: {
      backgroundColor: 'transparent',
    },
    lineDone: {
      backgroundColor: theme.colors.done,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    tag: {
      paddingHorizontal: theme.spacing.tight,
      paddingVertical: theme.spacing.xxs,
      borderRadius: theme.radii.stepTag,
      backgroundColor: theme.colors.rT,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
