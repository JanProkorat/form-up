import { Pressable, StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type RoundButtonProps = {
  icon: SFSymbol;
  /** Spoken name; an icon-only control always needs one. */
  label: string;
  onPress: () => void;
  /** `outlined` is a hairline circle on the surface colour, `bare` draws the glyph alone. */
  variant?: 'outlined' | 'bare';
  style?: StyleProp<ViewStyle>;
};

/** Round icon control of the Mix boards: back, close, compose, share and swap. */
export function RoundButton({ icon, label, onPress, variant = 'outlined', style }: RoundButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={theme.spacing.xs}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'outlined' && styles.outlined,
        pressed && styles.pressed,
        style,
      ]}
    >
      <SymbolView name={icon} weight="medium" tintColor={theme.colors.ink} size={theme.sizes.backIcon} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      width: theme.sizes.backButton,
      height: theme.sizes.backButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outlined: {
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
