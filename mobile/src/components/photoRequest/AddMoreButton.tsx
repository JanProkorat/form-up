import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type AddMoreButtonProps = {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
};

/** Dashed full-width "Add more photos" button under the picked photos (board `.add`). */
export function AddMoreButton({ label, busy, disabled, onPress }: AddMoreButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {busy ? (
        <ActivityIndicator color={theme.colors.mu} />
      ) : (
        <SymbolView name="plus" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixIconTileGlyph} />
      )}
      <Text variant="mixButton" color="mu">
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.md,
      height: theme.sizes.mixButtonFull + theme.spacing.xs,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.borderStrong,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
  });
