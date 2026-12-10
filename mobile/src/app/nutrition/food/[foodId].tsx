import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { foodSummaryName } from '@/api/foods';
import { getErrorStatus } from '@/api/errors';
import type { FoodSummary } from '@/api/generated';
import { isNutritionId } from '@/api/nutrition';
import { FoodFacts } from '@/components/nutrition/food/FoodFacts';
import { BowlBadge } from '@/components/nutrition/day/BowlBadge';
import { MacroRow } from '@/components/nutrition/day/MacroRow';
import { DetailLayout } from '@/components/nutrition/meal/DetailLayout';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { useMarkEatenFooter } from '@/components/nutrition/meal/MarkEatenButton';
import { formatWhole, macrosOf, scaleMacros } from '@/components/nutrition/meal/format';
import { DetailCard } from '@/components/nutrition/meal/DetailCard';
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
  // Without a portion (library food, ingredient) the figures are per 100 g.
  const shownGrams = grams ?? 100;
  const shown = used ?? per100;
  const eyebrow = grams === undefined
    ? t('nutritionFood.per100')
    : mealLabel
      ? `${mealLabel} · ${t('nutritionDay.food.inPlan')}`
      : recipeName
        ? '' // A library recipe's ingredient is neither in the plan nor off it.
        : t('nutritionDay.addFood.noMeal');

  return (
    <DetailLayout
      heroHeight={theme.sizes.recipeHero}
      imageUri={food.imageUrl}
      backLabel={t('onboarding.back')}
      onBack={onBack}
      title={t('nutritionDay.food.title')}
      footer={markEaten}
    >
      <View style={styles.eyebrow}>
        <BowlBadge />
        {eyebrow ? (
          <Text variant="mixSectionLabel" color="mu" style={styles.grow}>
            {eyebrow}
          </Text>
        ) : null}
      </View>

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

      <DetailCard>
        <View style={styles.amount}>
          <View style={styles.figure}>
            <Text variant="mixNum">{formatWhole(language, shownGrams)}</Text>
            <Text variant="mixSectionLabel" color="mu">
              {t('nutritionTab.sheet.unit')}
            </Text>
          </View>
          <View style={styles.figure}>
            <Text variant="mixNum">{formatWhole(language, shown.kcal)}</Text>
            <Text variant="mixSectionLabel" color="mu">
              {t('nutritionMeal.macros.kcal')}
            </Text>
          </View>
        </View>
      </DetailCard>

      <MacroRow macros={shown} />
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
    eyebrow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    grow: {
      flex: 1,
      minWidth: 0,
    },
    amount: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.xs,
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
  });
