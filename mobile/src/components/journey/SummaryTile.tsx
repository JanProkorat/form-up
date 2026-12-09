import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type SummaryTileProps = { label: string; value: string; detail: string };

/** One headline figure of a plan: small uppercase label, big number and a muted line under it (board `.dr` tile). */
export function SummaryTile({ label, value, detail }: SummaryTileProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View accessible accessibilityLabel={`${label}, ${value}, ${detail}`} style={styles.tile}>
      <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      <Text variant="mixNumSmall" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      <Text variant="mixSub" color="mu">
        {detail}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.xxs,
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    label: {
      textTransform: 'uppercase',
    },
  });
