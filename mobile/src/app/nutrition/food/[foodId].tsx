import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { foodSummaryName } from '@/api/foods';
import { getErrorStatus } from '@/api/errors';
import type { FoodSummary } from '@/api/generated';
import { isNutritionId } from '@/api/nutrition';
import { FoodFacts } from '@/components/nutrition/food/FoodFacts';
import { FoodMacros } from '@/components/nutrition/food/FoodMacros';
import { DetailLayout } from '@/components/nutrition/meal/DetailLayout';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { useMarkEatenFooter } from '@/components/nutrition/meal/MarkEatenButton';
import { formatWhole, macrosOf, scaleMacros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { useFoodDetail } from '@/hooks/useFoodDetail';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const MAX_GRAMS = 10000;

const parseGrams = (value: string | undefined): number | undefined => {
  const parsed = value === undefined ? NaN : Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_GRAMS ? parsed : undefined;
};

/** One food: what a meal or off-plan entry uses of it, its macros per 100 g, diets and allergens. */
export default function FoodDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ foodId?: string; grams?: string; meal?: string; mealId?: string; itemId?: string; recipeName?: string; servings?: string }>();
  const foodId = typeof params.foodId === 'string' ? params.foodId : '';
  const valid = isNutritionId(foodId);
  const query = useFoodDetail(foodId, valid);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));

  if (!valid || query.isPending || query.data === undefined) {
    const notFound = !valid || (query.isError && getErrorStatus(query.error) === 404);
    const pending = valid && query.isPending;
    return (
      <DetailState
        kind={pending ? 'pending' : notFound ? 'notFound' : isOfflineEmpty(query) ? 'offline' : 'error'}
        title={notFound ? t('nutritionFood.notFound.title') : t('nutritionFood.error.title')}
        body={notFound ? t('nutritionFood.notFound.body') : t('nutritionFood.error.body')}
        onBack={goBack}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <FoodDetailContent
      food={query.data}
      grams={typeof params.grams === 'string' ? parseGrams(params.grams) : undefined}
      mealKind={typeof params.meal === 'string' ? params.meal : undefined}
      mealId={typeof params.mealId === 'string' ? params.mealId : undefined}
      itemId={typeof params.itemId === 'string' ? params.itemId : undefined}
      recipeName={typeof params.recipeName === 'string' && params.recipeName.trim() ? params.recipeName.trim() : undefined}
      servings={typeof params.servings === 'string' && Number(params.servings) > 0 ? Number(params.servings) : undefined}
      onBack={goBack}
    />
  );
}

type FoodDetailContentProps = {
  food: FoodSummary;
  grams?: number;
  mealKind?: string;
  /** The plan meal and item the food was opened from; present only from a row that can log today. */
  mealId?: string;
  itemId?: string;
  /** Set when the food is an ingredient of a recipe: the recipe's name and its portion count. */
  recipeName?: string;
  servings?: number;
  onBack: () => void;
};

function FoodDetailContent({ food, grams, mealKind, mealId, itemId, recipeName, servings, onBack }: FoodDetailContentProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const per100 = macrosOf(food.nutrientValue);
  const used = grams === undefined ? undefined : scaleMacros(per100, grams / 100);
  const mealLabel = mealKind ? t(`nutritionMeal.kind.${mealKind}`, { defaultValue: '' }) : '';
  const markEaten = useMarkEatenFooter(mealId, itemId);

  return (
    <DetailLayout
      heroHeight={theme.sizes.recipeHero}
      imageUri={food.imageUrl}
      backLabel={t('onboarding.back')}
      onBack={onBack}
      title={t('nutritionDay.food.title')}
      footer={markEaten}
    >
      <View style={styles.title}>
        {recipeName && servings !== undefined ? (
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionDay.food.inRecipe', { recipe: recipeName, count: servings })}
          </Text>
        ) : null}
        <Text variant="mixH1" accessibilityRole="header">
          {foodSummaryName(food, language)}
        </Text>
      </View>

      {used && grams !== undefined ? (
        <View style={styles.used}>
          <Text variant="mixSectionLabel" color="mu" style={styles.usedLabel}>
            {mealLabel ? t('nutritionFood.inMeal', { meal: mealLabel }) : t('nutritionFood.eaten')}
          </Text>
          <Text variant="mixBodyStrong">
            {t('nutritionFood.usedAmount', {
              grams: formatWhole(language, grams),
              kcal: formatWhole(language, used.kcal),
            })}
          </Text>
        </View>
      ) : null}

      <FoodMacros per100={per100} />
      <FoodFacts food={food} />
    </DetailLayout>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    title: {
      gap: theme.spacing.xs,
      paddingHorizontal: theme.spacing.xxs,
    },
    used: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.mixOption,
      backgroundColor: theme.colors.gT,
    },
    usedLabel: {
      flex: 1,
      minWidth: 0,
    },
  });
