import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { MacroBadge } from '@/components/ui';
import type { MacroBadgeKey } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const KEYS: MacroBadgeKey[] = ['protein', 'carbs', 'fat', 'fiber'];

/** Protein, carbs, fat and fiber in grams, each behind its coloured letter badge. */
export function MacroRow({ macros }: { macros: Macros }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {KEYS.map((key) => {
        const shown = t('nutritionMeal.macros.grams', { value: formatWhole(i18n.language, macros[key]) });
        return (
          <View key={key} style={styles.cell}>
            <MacroBadge macro={key} />
            <Text variant="mixNumSmall" accessibilityLabel={`${t(`nutritionMeal.macros.${key}`)}, ${shown}`}>
              {shown}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.xxs,
    },
    cell: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
  });
