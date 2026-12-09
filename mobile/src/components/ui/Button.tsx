import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Colors, Theme, TypographyRole } from '@/theme';

/** `ink` is the main button, `soft` the quiet one, `outlined` the hairline one, `destructive` is red text only. */
export type UiButtonVariant = 'ink' | 'soft' | 'outlined' | 'destructive';
/** `full` is the 54px footer button; `small` the lean pill. */
export type UiButtonSize = 'default' | 'full' | 'small';

export type UiButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: UiButtonVariant;
  size?: UiButtonSize;
  icon?: ReactNode;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

type Look = { background: string; foreground: keyof Colors; border?: string };

const resolveLook = (theme: Theme, variant: UiButtonVariant): Look => {
  const { colors } = theme;
  switch (variant) {
    case 'soft':
      return { background: colors.soft, foreground: 'ink' };
    case 'outlined':
      return { background: 'transparent', foreground: 'ink', border: colors.line };
    case 'destructive':
      return { background: 'transparent', foreground: 'redI' };
    case 'ink':
      return { background: colors.act, foreground: 'onAct' };
  }
};

const typeRole: Record<UiButtonSize, TypographyRole> = {
  default: 'mixButton',
  full: 'mixButtonLarge',
  small: 'mixButtonSmall',
};

/** Mix pill button. Red is never a fill: the destructive variant only colours the label. */
export function Button({
  label,
  onPress,
  variant = 'ink',
  size = 'default',
  icon,
  disabled = false,
  style,
}: UiButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const look = resolveLook(theme, variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'full' ? styles.full : size === 'small' ? styles.small : styles.regular,
        variant === 'destructive' && styles.bare,
        {
          backgroundColor: look.background,
          borderColor: look.border,
          borderWidth: look.border ? theme.sizes.borderStrong : 0,
        },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text variant={typeRole[size]} color={look.foreground}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.snug,
      borderRadius: theme.radii.pill,
    },
    regular: {
      height: theme.sizes.mixButton,
      paddingHorizontal: theme.spacing.roomy,
    },
    full: {
      height: theme.sizes.mixButtonFull,
      paddingHorizontal: theme.spacing.roomy,
      alignSelf: 'stretch',
    },
    small: {
      height: theme.sizes.mixButtonSmall,
      paddingHorizontal: theme.spacing.md,
    },
    bare: {
      paddingHorizontal: theme.spacing.xxs,
    },
    icon: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
  });
