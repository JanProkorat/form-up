import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type OptionRowProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

/** One multi-select answer too long for a chip: a card row with a check box on the right. */
export function OptionRow({ label, selected, onPress }: OptionRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}
    >
      <Text variant="mixCardTitle" style={styles.label}>
        {label}
      </Text>
      <View style={[styles.box, selected && styles.boxOn]}>
        {selected ? (
          <SymbolView name="checkmark" weight="bold" tintColor={theme.colors.onAct} size={theme.sizes.checkboxGlyph} />
        ) : null}
      </View>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixOptionMin,
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    selected: {
      borderColor: theme.colors.act,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    label: {
      flex: 1,
      minWidth: 0,
    },
    box: {
      width: theme.sizes.mixRadio,
      height: theme.sizes.mixRadio,
      borderRadius: theme.radii.checkbox,
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.mu,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxOn: {
      borderColor: theme.colors.act,
      backgroundColor: theme.colors.act,
    },
  });
