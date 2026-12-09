import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

type MacroKey = 'protein' | 'carbs' | 'fat' | 'fiber';

const MACROS: { key: MacroKey; badge: keyof Colors }[] = [
  { key: 'protein', badge: 'macroProtein' },
  { key: 'carbs', badge: 'macroCarbs' },
  { key: 'fat', badge: 'macroFat' },
  { key: 'fiber', badge: 'macroFiber' },
];

type MacroBadgesProps = { macros: Macros };

/** Protein, carbs, fat and fibre as a coloured letter badge and the grams, the board's macro row. */
export function MacroBadges({ macros }: MacroBadgesProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {MACROS.map(({ key, badge }) => {
        const grams = t('nutritionMeal.macros.grams', { value: formatWhole(i18n.language, macros[key]) });
        return (
          <View key={key} accessible accessibilityLabel={`${t(`nutritionMeal.macros.${key}`)}, ${grams}`} style={styles.item}>
            <View style={[styles.badge, { backgroundColor: theme.colors[badge] }]}>
              <Text variant="micro" color="onAccent">
                {t(`nutritionLibrary.macroLetters.${key}`)}
              </Text>
            </View>
            <Text variant="mixNumSmall">{grams}</Text>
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
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    badge: {
      width: theme.sizes.roleBadge,
      height: theme.sizes.roleBadge,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
