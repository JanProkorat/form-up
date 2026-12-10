import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { StepDot } from '@/components/ui';
import type { StepState } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type TimelineRowProps = {
  state: StepState;
  title: string;
  /** Muted text on the right, such as a weekday or a session count. */
  detail?: string;
  /** Element on the right instead of the detail, such as the "now" tag. */
  trailing?: ReactNode;
  /** Draws the line down to the next row. */
  connector?: boolean;
  /** Muted title: finished and upcoming rows. */
  muted?: boolean;
  /** Title keeps its natural width; the detail shrinks and ellipsizes instead. */
  fixedTitle?: boolean;
  onPress?: () => void;
};

/** One row of a vertical timeline: status dot, display title, detail (board `.tli`). */
export function TimelineRow({ state, title, detail, trailing, connector = false, muted = false, fixedTitle = false, onPress }: TimelineRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const content = (
    <>
      <StepDot state={state} />
      <Text variant="mixDlSmall" color={muted ? 'mu' : 'ink'} numberOfLines={1} style={fixedTitle ? styles.titleFixed : styles.title}>
        {title}
      </Text>
      {trailing ?? (detail ? (
        <Text variant="mixSectionLabel" color="mu" numberOfLines={fixedTitle ? 1 : undefined} style={fixedTitle ? styles.detailFlex : undefined}>
          {detail}
        </Text>
      ) : null)}
    </>
  );
  const line = connector ? (
    <View
      style={[styles.line, { backgroundColor: state === 'done' ? theme.colors.done : theme.colors.line }]}
    />
  ) : null;

  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={detail ? `${title}, ${detail}` : title}
          onPress={onPress}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
      {line}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      height: theme.sizes.mixButton,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    titleFixed: {
      flexShrink: 0,
    },
    detailFlex: {
      flex: 1,
      minWidth: 0,
      textAlign: 'right',
    },
    line: {
      position: 'absolute',
      left: theme.sizes.mixStatusDot / 2 - theme.sizes.mixStatusRing / 2,
      top: (theme.sizes.mixButton + theme.sizes.mixStatusDot) / 2 + theme.sizes.mixStatusRing,
      height: theme.spacing.lg,
      width: theme.sizes.mixStatusRing,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
