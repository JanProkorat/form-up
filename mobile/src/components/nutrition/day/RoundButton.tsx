import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type RoundButtonProps = {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  /** `surface` is the hairline circle of a header, `soft` the quiet footer circle, `ink` the dark action circle. */
  tone?: 'surface' | 'soft' | 'ink';
  /** `large` matches the 54px footer button beside it. */
  size?: 'default' | 'large';
  busy?: boolean;
};

/** Round icon button of the Mix boards (header back and more, footer plus). */
export function RoundButton({ symbol, label, onPress, tone = 'surface', size = 'default', busy = false }: RoundButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const diameter = size === 'large' ? theme.sizes.mixButtonFull : theme.sizes.mixButton;
  const glyph = size === 'large' ? theme.sizes.searchFabGlyph : theme.sizes.mixChevron;
  const ink = tone === 'ink';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { width: diameter, height: diameter },
        tone === 'surface' && styles.surface,
        tone === 'soft' && styles.soft,
        ink && styles.ink,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink ? theme.colors.onAct : theme.colors.ink} />
      ) : (
        <SymbolView name={symbol} weight="semibold" tintColor={ink ? theme.colors.onAct : theme.colors.ink} size={glyph} />
      )}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      flexShrink: 0,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    surface: {
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    soft: {
      backgroundColor: theme.colors.soft,
    },
    ink: {
      backgroundColor: theme.colors.act,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
