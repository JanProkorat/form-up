import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type OtherPlanRow = {
  planId: string;
  title: string;
  /** "From 13 Dec", "Finished". */
  detail: string;
};

type OtherPlansProps = {
  rows: readonly OtherPlanRow[];
  onOpen: (planId: string) => void;
};

/** The client's other plans (upcoming and finished) under the running one; a row opens that plan. */
export function OtherPlans({ rows, onOpen }: OtherPlansProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  if (rows.length === 0) return null;

  return (
    <Card padded style={styles.card}>
      <SectionLabel>{t('nutritionLibrary.plans.other')}</SectionLabel>
      {rows.map((row, index) => (
        <Pressable
          key={row.planId}
          accessibilityRole="button"
          accessibilityLabel={`${row.title}, ${row.detail}`}
          onPress={() => onOpen(row.planId)}
          style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
        >
          <Text variant="mixRowTitle" numberOfLines={1} style={styles.title}>
            {row.title}
          </Text>
          <Text variant="mixSectionLabel" color="mu">
            {row.detail}
          </Text>
          <View>
            <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.roomy,
      paddingHorizontal: theme.spacing.roomy,
    },
    row: {
      minHeight: theme.sizes.mixRow + theme.spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
