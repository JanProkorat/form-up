import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type UiCardProps = {
  children: ReactNode;
  /** Pads all four sides (board `.c.pad`); off gives the slim list-card inset. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Mix card: white surface, hairline border, 24px radius. */
export function Card({ children, padded = false, style }: UiCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return <View style={[styles.card, padded ? styles.padded : styles.inset, style]}>{children}</View>;
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      borderRadius: theme.radii.mixCard,
    },
    inset: {
      paddingVertical: theme.spacing.hair,
      paddingHorizontal: theme.spacing.xl,
    },
    padded: {
      padding: theme.spacing.xl,
    },
  });
