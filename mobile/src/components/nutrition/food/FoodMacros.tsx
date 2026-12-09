import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MacroRow } from '@/components/nutrition/day/MacroRow';
import { DetailCard } from '@/components/nutrition/meal/DetailCard';
import { formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type FoodMacrosProps = { per100: Macros };

/** Energy and macros of a food per 100 g, each macro behind its coloured letter badge. */
export function FoodMacros({ per100 }: FoodMacrosProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <DetailCard>
      <View style={styles.root}>
        <Text variant="mixSectionLabel" color="mu">
          {t('nutritionFood.per100')}
        </Text>
        <View style={styles.energy}>
          <Text variant="mixNum">{formatWhole(i18n.language, per100.kcal)}</Text>
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionMeal.macros.kcal')}
          </Text>
        </View>
        <MacroRow macros={per100} />
      </View>
    </DetailCard>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.md,
    },
    energy: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
  });
