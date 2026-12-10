import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { MealFood } from '@/api/generated';
import { foodMacros, foodName, formatAmount, formatWhole } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type RecipeIngredientsProps = {
  foods: MealFood[];
  /** Portions the amounts are scaled to; the recipe's own amounts are for `baseServings`. */
  portions: number;
  baseServings: number;
  /** Named on the food screen so it can say which recipe the amount belongs to. */
  recipeName: string;
  /** Kind of the plan meal the recipe belongs to, when opened from one. */
  mealKind?: string;
};

/** Ingredients with the amount and energy for the chosen portions; a row opens the food. */
export function RecipeIngredients({ foods, portions, baseServings, recipeName, mealKind }: RecipeIngredientsProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const language = i18n.language;

  return (
    <Card padded style={styles.card}>
      <View style={styles.header}>
        <Text variant="mixH2" accessibilityRole="header">
          {t('nutritionRecipe.ingredients.title')}
        </Text>
        <Text variant="mixSectionLabel" color="mu">
          {t('nutritionRecipe.ingredients.forPortions', { count: portions, value: formatAmount(language, portions) })}
        </Text>
      </View>
      {foods.map((food, index) => {
        const grams = ((food.amountGrams ?? 0) / baseServings) * portions;
        const foodId = food.foodExternalId;
        const content = (
          <>
            <View style={styles.copy}>
              <Text variant="mixRowTitle" numberOfLines={2}>
                {foodName(food, language)}
              </Text>
              <Text variant="mixSectionLabel" color="mu">
                {t('nutritionRecipe.ingredients.kcal', { value: formatWhole(language, foodMacros(food, grams).kcal) })}
              </Text>
            </View>
            <Text variant="mixRowTitle">
              {t('nutritionRecipe.ingredients.grams', { value: formatWhole(language, grams) })}
            </Text>
            <View style={styles.chevron}>
              {foodId ? (
                <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
              ) : null}
            </View>
          </>
        );
        const rowStyle = index > 0 ? [styles.row, styles.divider] : styles.row;
        if (!foodId) {
          return (
            <View key={`${index}`} style={rowStyle}>
              {content}
            </View>
          );
        }
        return (
          <Pressable
            key={`${foodId}-${index}`}
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: '/nutrition/food/[foodId]',
                params: {
                  foodId,
                  grams: String(Math.round(grams * 10) / 10),
                  recipeName,
                  servings: String(portions),
                  ...(mealKind ? { meal: mealKind } : {}),
                },
              })
            }
            style={rowStyle}
          >
            {content}
          </Pressable>
        );
      })}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      padding: theme.spacing.roomy,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.md,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    chevron: {
      width: theme.sizes.mixChevron,
    },
  });
