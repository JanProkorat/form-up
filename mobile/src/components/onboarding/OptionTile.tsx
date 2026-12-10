import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

/** Brand red, training orange or nutrition green: the colour of the area an answer belongs to. */
export type OptionTone = 'brand' | 'training' | 'nutrition';

const tones: Record<OptionTone, { tile: keyof Colors; glyph: keyof Colors }> = {
  brand: { tile: 'rT', glyph: 'rI' },
  training: { tile: 'oT', glyph: 'oI' },
  nutrition: { tile: 'gT', glyph: 'gI' },
};

type OptionTileProps = {
  symbol: SFSymbol;
  tone: OptionTone;
};

/** Round tinted icon tile at the start of an answer card. */
export function OptionTile({ symbol, tone }: OptionTileProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const look = tones[tone];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tile, { backgroundColor: theme.colors[look.tile] }]}
    >
      <SymbolView
        name={symbol}
        weight="medium"
        tintColor={theme.colors[look.glyph]}
        size={theme.sizes.mixIconTileGlyph}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tile: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
