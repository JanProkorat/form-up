import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type SentSummaryProps = {
  symbol: SFSymbol;
  /** Green for a form (nutrition area), neutral for photos. */
  tone: 'nutrition' | 'neutral';
  title: string;
  meta: string;
  /** A link on the right, such as "View"; omit for a plain card. */
  action?: { label: string; onPress: () => void };
};

/** The card under a sent confirmation: what arrived, when, and an optional link to see it. */
export function SentSummary({ symbol, tone, title, meta, action }: SentSummaryProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const nutrition = tone === 'nutrition';

  const body = (
    <Card padded style={styles.card}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.icon, { backgroundColor: nutrition ? theme.colors.gT : theme.colors.soft }]}
      >
        <SymbolView name={symbol} tintColor={nutrition ? theme.colors.gI : theme.colors.ink} size={theme.sizes.mixIconTileGlyph} />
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
