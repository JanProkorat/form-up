import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type FlowHeroProps = {
  /** `done` is the red seal with a tick; `quiet` a soft circle for something that is over. */
  tone: 'done' | 'quiet';
  symbol: SFSymbol;
  title?: string;
  body: string;
};

/** Centred icon circle, display title and one line of copy: the sent and closed screens. */
export function FlowHero({ tone, symbol, title, body }: FlowHeroProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const done = tone === 'done';

  return (
    <View style={styles.hero}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.seal, { backgroundColor: done ? theme.colors.done : theme.colors.soft }]}
      >
        <SymbolView
          name={symbol}
          weight={done ? 'bold' : 'medium'}
          tintColor={done ? theme.colors.onAccent : theme.colors.mu}
          size={theme.sizes.heroGlyph}
        />
      </View>
      {title ? (
        <Text variant="mixH1" accessibilityRole="header" style={styles.centered}>
          {title}
        </Text>
      ) : null}
      <Text variant="mixBody" color="mu" style={styles.centered}>
        {body}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    hero: {
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    seal: {
      width: theme.sizes.heroIcon + theme.spacing.huge,
      height: theme.sizes.heroIcon + theme.spacing.huge,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    centered: {
      textAlign: 'center',
    },
  });
