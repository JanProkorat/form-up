import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type NumberScaleProps = {
  min: number;
  max: number;
  /** `null` while nothing is picked. */
  value: number | null;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** Words under the two ends of the scale. */
  low?: string;
  high?: string;
};

/** Row of round numbers, `min` to `max`; the picked one is filled red (board `.sc5`). */
export function NumberScale({ min, max, value, onChange, accessibilityLabel, low, high }: NumberScaleProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const numbers = Array.from({ length: max - min + 1 }, (_, index) => min + index);

  return (
    <View style={styles.root}>
      <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.row}>
        {numbers.map((number) => {
          const selected = number === value;
          return (
            <Pressable
              key={number}
              accessibilityRole="radio"
              accessibilityLabel={String(number)}
              accessibilityState={{ selected }}
              onPress={() => onChange(number)}
              style={[styles.cell, selected && styles.on]}
            >
              <Text variant="mixChip" color={selected ? 'onAccent' : 'ink'}>
                {String(number)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {low !== undefined && high !== undefined ? (
        <View style={styles.ends}>
          <Text variant="mixSub" color="mu">
            {low}
          </Text>
          <Text variant="mixSub" color="mu">
            {high}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      gap: theme.spacing.xxs,
    },
    cell: {
      flex: 1,
      height: theme.sizes.mixChip,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    on: {
      backgroundColor: theme.colors.red,
      borderColor: theme.colors.red,
    },
    ends: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
  });
