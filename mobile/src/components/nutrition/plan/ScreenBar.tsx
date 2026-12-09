import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type RoundIconButtonProps = {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

/** Round hairline control of the Mix boards (`.ib`): back, close, share and week arrows. */
export function RoundIconButton({ symbol, label, onPress, disabled = false }: RoundIconButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <SymbolView name={symbol} weight="medium" tintColor={theme.colors.ink} size={theme.sizes.backIcon} />
    </Pressable>
  );
}

type ScreenBarProps = {
  title: string;
  backLabel: string;
  onBack: () => void;
  /** `close` swaps the back chevron for an X, as the cook-mode board does. */
  icon?: 'back' | 'close';
  /** Controls at the end of the bar: share, week arrows, the filters pill. */
  trailing?: ReactNode;
};

/** Top bar of the nutrition library screens: round back button with the screen title beside it. */
export function ScreenBar({ title, backLabel, onBack, icon = 'back', trailing }: ScreenBarProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <RoundIconButton symbol={icon === 'close' ? 'xmark' : 'chevron.left'} label={backLabel} onPress={onBack} />
        <Text variant="mixH1" accessibilityRole="header" numberOfLines={2} style={styles.title}>
          {title}
        </Text>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      <OfflineBanner short />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingTop: theme.spacing.safeAreaGap,
    },
    title: {
      flex: 1,
      minWidth: 0,
      color: theme.colors.ink,
    },
    trailing: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    round: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
  });
