import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type SegmentOption<T extends string> = { value: T; label: string };

export type SegmentedControlProps<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Soft pill track with one ink-filled selected segment (board `.sc`). */
export function SegmentedControl<T extends string>({ options, value, onChange }: SegmentedControlProps<T>) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View accessibilityRole="tablist" style={styles.track}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.item, selected && styles.on]}
          >
            <Text variant="mixChip" color={selected ? 'onAct' : 'mu'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      gap: theme.spacing.xxs,
      padding: theme.spacing.xxs,
      borderRadius: theme.radii.mixSegment,
      backgroundColor: theme.colors.soft,
    },
    item: {
      flex: 1,
      height: theme.sizes.mixSegment,
      borderRadius: theme.radii.mixSegmentItem,
      alignItems: 'center',
      justifyContent: 'center',
    },
    on: {
      backgroundColor: theme.colors.act,
    },
  });
