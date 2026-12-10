import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Green round bowl icon that marks the nutrition area in a card or screen head. */
export function BowlBadge() {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.circle}>
      <SymbolView name="fork.knife" weight="medium" tintColor={theme.colors.onNutrition} size={theme.sizes.mixIconTileGlyph + theme.spacing.xxs} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    circle: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      flexShrink: 0,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.nutrition,
    },
  });
