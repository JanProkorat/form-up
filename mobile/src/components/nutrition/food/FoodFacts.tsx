import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FoodSummary } from '@/api/generated';
import { Text } from '@/components/Text';
import { AllergenTag, DietTag } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type FoodFactsProps = { food: FoodSummary };

/** Diets the food suits as tags, then its allergens on one line. */
export function FoodFacts({ food }: FoodFactsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const diets = food.dietaryPreferences ?? [];
  const allergens = food.allergens ?? [];

  return (
    <View style={styles.root}>
      {diets.length > 0 ? (
        <View style={styles.tags}>
          {diets.map((diet) => (
            <DietTag key={diet} value={diet} />
          ))}
        </View>
      ) : null}
      <View style={styles.allergens}>
        <Text variant="mixSectionLabel" color="mu">
          {t('nutritionFood.allergens')}
        </Text>
        {allergens.length > 0 ? (
          <View style={[styles.tags, styles.grow]}>
            {allergens.map((allergen) => (
              <AllergenTag key={allergen} value={allergen} />
            ))}
          </View>
        ) : (
          <Text variant="mixBody">{t('nutritionFood.noAllergens')}</Text>
        )}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.md,
    },
    tags: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
    allergens: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxs,
    },
    grow: {
      flex: 1,
    },
  });
