import { StyleSheet, Text as RNText } from 'react-native';
import type { TextProps as RNTextProps, TextStyle } from 'react-native';

import { accentLineRatio, accentRoles, useTheme } from '@/theme';
import type { Colors, TypographyRole } from '@/theme';

export type TextProps = RNTextProps & {
  /** Typography role from the theme (named `variant` because `role` is a React Native ARIA prop). */
  variant?: TypographyRole;
  color?: keyof Colors;
};

/**
 * Gives an Archivo letter style room above its first line so iOS does not clip accents, and cancels it with a
 * negative top margin; the board's tight line height stays, so later lines' accents draw into the line above.
 */
function withAccentRoom(style: TextStyle | undefined): TextStyle | undefined {
  if (!style) return style;
  const { fontSize, lineHeight } = style;
  if (fontSize === undefined || lineHeight === undefined) return style;
  const extra = Math.ceil(fontSize * accentLineRatio) - lineHeight;
  if (extra <= 0) return style;
  const top = style.marginTop ?? style.marginVertical ?? style.margin ?? 0;
  const padTop = style.paddingTop ?? style.paddingVertical ?? style.padding ?? 0;
  if (typeof top !== 'number' || typeof padTop !== 'number') return style;
  return { ...style, paddingTop: padTop + extra, marginTop: top - extra };
}

export function Text({ variant = 'body', color = 'ink', style, ...rest }: TextProps) {
  const theme = useTheme();
  const merged = [theme.typography[variant], { color: theme.colors[color] }, style];
  return (
    <RNText
      {...rest}
      style={accentRoles.includes(variant) ? withAccentRoom(StyleSheet.flatten(merged) ?? undefined) : merged}
    />
  );
}
