import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { Display } from './Display';
import type { CardFigure } from './SessionCard';

type DiscProps = {
  tone: 'training' | 'nutrition' | 'neutral';
  symbol: SFSymbol;
};

/** Round area disc: orange for training, green for nutrition, grey for the rest (board `.dc`). */
export function RowDisc({ tone, symbol }: DiscProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { colors } = theme;
  const palette =
    tone === 'training'
      ? { fill: colors.training, ink: colors.onTraining }
      : tone === 'nutrition'
        ? { fill: colors.nutrition, ink: colors.onNutrition }
        : { fill: colors.soft, ink: colors.ink };

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, { backgroundColor: palette.fill }]}
    >
      <SymbolView name={symbol} weight="semibold" tintColor={palette.ink} size={theme.sizes.mixIconTileGlyph + 2} />
    </View>
  );
}

type AreaRowProps = {
  /** Round badge at the left: a `RowDisc` or a coach avatar. */
  badge: ReactNode;
  /** Small caps line above the title. */
  eyebrow?: string;
  title: string;
  /** Smaller title (26 instead of 30) for rows that carry an eyebrow line. */
  compactTitle?: boolean;
  /** Figure at the right, such as the days to go. */
  figure?: CardFigure;
  /** Control at the right; with none, a tappable row shows a chevron. */
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
};

/** One-line card of Today: badge, title and a figure or button (board `.dr` rows). */
export function AreaRow({
  badge,
  eyebrow,
  title,
  compactTitle = false,
  figure,
  trailing,
  onPress,
  accessibilityLabel,
}: AreaRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  const content = (
    <>
      {badge}
      <View style={styles.text}>
        {eyebrow ? (
          <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
            {eyebrow}
          </Text>
        ) : null}
        <Display title size={compactTitle ? 'rowTitle' : 'areaTitle'} numberOfLines={2}>
          {title}
        </Display>
      </View>
      {figure ? (
        <View style={styles.figure} accessible accessibilityLabel={`${figure.value} ${figure.unit}`}>
          <Display size="tileNumber">{figure.value}</Display>
          <Text variant="mixSectionLabel" color="mu">
            {figure.unit}
          </Text>
        </View>
      ) : null}
      {trailing ??
        (onPress && !figure ? (
          <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
        ) : null)}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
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
      gap: theme.spacing.xl,
      minHeight: theme.sizes.areaRowMin,
      paddingVertical: theme.spacing.lg,
      paddingLeft: theme.spacing.xl,
      paddingRight: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    disc: {
      width: theme.sizes.areaDisc,
      height: theme.sizes.areaDisc,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.xxs,
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.xxs,
    },
  });
