import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MacroRow } from '@/components/nutrition/day/MacroRow';
import { formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Energy in the display font, with the macros under it behind their coloured letter badges. */
export function MacroStrip({ macros }: { macros: Macros }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const kcal = formatWhole(i18n.language, macros.kcal);

  return (
    <View style={styles.root}>
      <View accessible accessibilityLabel={`${t('nutritionMeal.macros.kcal')}, ${kcal}`} style={styles.energy}>
        <Text variant="mixNum">{kcal}</Text>
        <Text variant="mixSectionLabel" color="mu">
          {t('nutritionMeal.macros.kcal')}
        </Text>
      </View>
      <MacroRow macros={macros} />
    </View>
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
