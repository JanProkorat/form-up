import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Bottom bar with the screen's main button, above the safe area (board `.foot`). */
export function FooterBar({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets.bottom);

  return <View style={styles.bar}>{children}</View>;
}

const makeStyles = (theme: Theme, bottomInset: number) =>
  StyleSheet.create({
    bar: {
      gap: theme.spacing.sm,
      paddingTop: theme.spacing.xs,
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: bottomInset + theme.spacing.xs,
      backgroundColor: theme.colors.ground,
    },
  });
