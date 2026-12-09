import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type DetailRow = { key: string; label: string; value: string; symbol?: SFSymbol };

type DetailRowsProps = { rows: readonly DetailRow[] };

/** Label and value rows in small caps, separated by hairlines; shared by the intro and closed cards. */
export function DetailRows({ rows }: DetailRowsProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View>
      {rows.map((row, index) => (
        <View key={row.key} style={[styles.row, index > 0 ? styles.divided : null]}>
          <Text variant="mixSectionLabel" color="mu" style={styles.label}>
            {row.label}
          </Text>
          <View style={styles.valueSide}>
            {row.symbol ? (
              <SymbolView
                name={row.symbol}
                tintColor={theme.colors.mu}
                size={theme.sizes.rowGlyph}
              />
            ) : null}
            <Text variant="mixSectionLabel" color="mu" style={styles.value}>
              {row.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
    },
    divided: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    label: {
      flexShrink: 0,
    },
    valueSide: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: theme.spacing.xs,
    },
    value: {
      flexShrink: 1,
      textAlign: 'right',
    },
  });
