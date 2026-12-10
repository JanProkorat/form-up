import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

export type ListRowProps = {
  title: string;
  /** Second line under the title; makes the row two-line. */
  subtitle?: string;
  /** Round icon tile on the left. */
  icon?: SFSymbol;
  /** Tint pair of the icon tile: brand red by default, training orange or nutrition green. */
  iconTone?: 'brand' | 'training' | 'nutrition';
  /** Muted value on the right, such as the current language. */
  value?: string;
  /** Element on the right instead of a value, such as a switch. */
  trailing?: ReactNode;
  /** Title in destructive red text. */
  destructive?: boolean;
  /** Hides the chevron on a tappable row that is an action, not a drill-down. */
  noChevron?: boolean;
  /** Draws the top hairline; the first row of a card leaves it off. */
  divider?: boolean;
  /** Shows a chevron when the row has a handler. */
  onPress?: () => void;
  /** Screen-reader label when the title and value do not say enough, such as a count in `trailing`. */
  accessibilityLabel?: string;
};

const tones: Record<NonNullable<ListRowProps['iconTone']>, { tile: keyof Colors; glyph: keyof Colors }> = {
  brand: { tile: 'rT', glyph: 'rI' },
  training: { tile: 'oT', glyph: 'oI' },
  nutrition: { tile: 'gT', glyph: 'gI' },
};

/** One row of a Mix card: optional icon, one or two lines, a value or control, a chevron when tappable. */
export function ListRow({
  title,
  subtitle,
  icon,
  iconTone = 'brand',
  value,
  trailing,
  destructive = false,
  noChevron = false,
  divider = false,
  onPress,
  accessibilityLabel,
}: ListRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const tone = tones[iconTone];
  const label = accessibilityLabel ?? (value ? `${title}, ${value}` : title);

  const content = (
    <>
      {icon ? (
        <View style={[styles.tile, { backgroundColor: theme.colors[tone.tile] }]}>
          <SymbolView
            name={icon}
            weight="medium"
            tintColor={theme.colors[tone.glyph]}
            size={theme.sizes.mixIconTileGlyph}
          />
        </View>
      ) : null}
      <View style={[styles.text, value ? styles.textFixed : null]}>
        <Text variant="mixRowTitle" color={destructive ? 'redI' : 'ink'} numberOfLines={subtitle ? 2 : 1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="mixSub" color="mu" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="mixSectionLabel" color="mu" numberOfLines={1} ellipsizeMode="tail" style={styles.value}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && !destructive && !noChevron ? (
        <SymbolView
          name="chevron.right"
          weight="medium"
          tintColor={theme.colors.mu}
          size={theme.sizes.mixChevron}
        />
      ) : null}
    </>
  );

  const rowStyle = [styles.row, divider && styles.divider, subtitle ? styles.two : null];

  if (!onPress) {
    return (
      <View accessible={!trailing} accessibilityLabel={label} style={rowStyle}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${label}, ${subtitle}` : label}
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
      paddingVertical: theme.spacing.xs,
    },
    two: {
      minHeight: theme.sizes.mixRowTwo,
      paddingVertical: theme.spacing.tight,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    tile: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair / 2,
    },
    // With a value, the title keeps its width and the value truncates instead.
    textFixed: {
      flex: 0,
      flexGrow: 1,
      flexShrink: 0,
    },
    value: {
      flexShrink: 1,
      textAlign: 'right',
    },
  });
