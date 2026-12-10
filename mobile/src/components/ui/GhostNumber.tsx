import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type GhostNumberProps = {
  /** The number, usually today's day of the month or a week number. */
  children: string | number;
};

/** Giant faint number behind a screen header (board `.ghost`). Decorative: hidden from screen readers. */
export function GhostNumber({ children }: GhostNumberProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Text
      variant="mixGhost"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.ghost}
    >
      {String(children)}
    </Text>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    ghost: {
      position: 'absolute',
      right: theme.sizes.mixGhostOffsetRight,
      top: theme.sizes.mixGhostOffsetTop,
      opacity: theme.opacity.mixGhost,
    },
  });
