import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type Stat = { key: string; value: string; label: string };

/** Headline numbers in a row: big number, small uppercase unit below (board `.bignum` + `.unit`). */
export function StatsStrip({ stats }: { stats: Stat[] }) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {stats.map((stat) => (
        <View key={stat.key} accessible accessibilityLabel={`${stat.label}, ${stat.value}`} style={styles.stat}>
          <Text variant="mixNum" numberOfLines={1} adjustsFontSizeToFit>
            {stat.value}
          </Text>
          <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.unit}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    stat: {
      flexShrink: 1,
      gap: theme.spacing.xxs,
    },
    unit: {
      textTransform: 'uppercase',
    },
  });
