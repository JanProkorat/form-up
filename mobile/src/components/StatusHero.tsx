import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type StatusHeroProps = {
  symbol: SFSymbol;
  /** `tint` is the brand-red tile; `done` is the solid red tile with a white glyph; `quiet` a soft circle with a muted glyph. */
  tone?: 'tint' | 'done' | 'quiet';
  title?: string;
  /** Text under the title; a string is styled as the muted paragraph, a node is rendered as given. */
  body?: ReactNode;
};

/** Centred status block of the start flow: round icon, big title, muted paragraph. */
export function StatusHero({ symbol, tone = 'tint', title, body }: StatusHeroProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { colors } = theme;
  const look =
    tone === 'done'
      ? { background: colors.done, glyph: colors.onAccent }
      : tone === 'quiet'
        ? { background: colors.soft, glyph: colors.mu }
        : { background: colors.rT, glyph: colors.rI };

  return (
    <View style={styles.hero}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.circle, { backgroundColor: look.background }]}
      >
        <SymbolView name={symbol} weight="semibold" tintColor={look.glyph} size={theme.sizes.heroGlyph} />
      </View>
      {title ? (
        <Text variant="mixH1" accessibilityRole="header" style={styles.centered}>
          {title}
        </Text>
      ) : null}
      {typeof body === 'string' ? (
        <Text variant="mixBody" color="mu" style={styles.centered}>
          {body}
        </Text>
      ) : (
        body
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    hero: {
      alignItems: 'center',
      gap: theme.spacing.xl,
      paddingHorizontal: theme.spacing.md,
    },
    circle: {
      width: theme.sizes.heroIcon,
      height: theme.sizes.heroIcon,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    centered: {
      textAlign: 'center',
    },
  });
