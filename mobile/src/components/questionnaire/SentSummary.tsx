import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type SentSummaryProps = {
  symbol: SFSymbol;
  /** Orange when a trainer asked, green when a nutritionist asked, neutral for photos or an unknown coach. */
  tone: 'training' | 'nutrition' | 'neutral';
  title: string;
  meta: string;
  /** A link on the right, such as "View"; omit for a plain card. */
  action?: { label: string; onPress: () => void };
};

/** The card under a sent confirmation: what arrived, when, and an optional link to see it. */
export function SentSummary({ symbol, tone, title, meta, action }: SentSummaryProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { colors } = theme;
  const palette =
    tone === 'training'
      ? { tile: colors.oT, ink: colors.oI }
      : tone === 'nutrition'
        ? { tile: colors.gT, ink: colors.gI }
        : { tile: colors.soft, ink: colors.ink };

  const body = (
    <Card padded style={styles.card}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.icon, { backgroundColor: palette.tile }]}
      >
        <SymbolView name={symbol} tintColor={palette.ink} size={theme.sizes.mixIconTileGlyph} />
      </View>
      <View style={styles.copy}>
        <Text variant="mixRowTitle" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="mixSub" color="mu">
          {meta}
        </Text>
      </View>
      {action ? (
        <Text variant="mixButtonSmall" style={styles.link} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {action.label}
        </Text>
      ) : null}
    </Card>
  );

  if (!action) return body;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${title}, ${meta}. ${action.label}`} onPress={action.onPress}>
      {body}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    icon: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    link: {
      textDecorationLine: 'underline',
    },
  });
