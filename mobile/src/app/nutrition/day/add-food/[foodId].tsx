import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { foodSummaryName } from '@/api/foods';
import { getErrorStatus } from '@/api/errors';
import type { FoodSummary } from '@/api/generated';
import {
  DAY_LOG_VERSION_CONFLICT,
  MEAL_LOCKED,
  OFF_PLAN_MAX_GRAMS,
  PAST_DAY_LOCKED,
  getTopLevelErrorCode,
  isNutritionId,
} from '@/api/nutrition';
import { MacroRow } from '@/components/nutrition/day/MacroRow';
import { mealTitle } from '@/components/nutrition/day/mealTitle';
import { useMealDay } from '@/components/nutrition/day/useMealDay';
import { DetailCard } from '@/components/nutrition/meal/DetailCard';
import { DetailLayout } from '@/components/nutrition/meal/DetailLayout';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { formatWhole, macrosOf, scaleMacros } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { Button, Chip, Stepper } from '@/components/ui';
import { useFoodDetail } from '@/hooks/useFoodDetail';
import { useNutritionWeekPlan } from '@/hooks/useNutritionWeekPlan';
import { useAddOffPlanFood } from '@/hooks/useOffPlanFood';
import { newClientId } from '@/lib/outbox/id';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const QUICK_AMOUNTS = [50, 100, 150, 200] as const;
const STEP_GRAMS = 10;
const START_GRAMS = 100;

/** Add food, step two: how much of the picked food, and which meal it joins. */
export default function AddFoodAmountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ foodId?: string; mealId?: string; from?: string }>();
  const foodId = typeof params.foodId === 'string' ? params.foodId : '';
  const valid = isNutritionId(foodId);
  const query = useFoodDetail(foodId, valid);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));

  if (!valid || query.data === undefined) {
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
    <AmountContent
      food={query.data}
      mealId={typeof params.mealId === 'string' ? params.mealId : undefined}
      fromMeal={params.from === 'meal'}
      onBack={goBack}
    />
  );
}

type AmountContentProps = { food: FoodSummary; mealId?: string; fromMeal: boolean; onBack: () => void };

function AmountContent({ food, mealId, fromMeal, onBack }: AmountContentProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const weekPlan = useNutritionWeekPlan();
  const day = useMealDay(weekPlan.data?.days, null);
  const add = useAddOffPlanFood();
  const [grams, setGrams] = useState(START_GRAMS);
  const [failure, setFailure] = useState<'conflict' | 'missing' | 'locked' | 'generic' | null>(null);

  // A meal id the plan does not have is dropped, so the food is saved outside every meal.
  const meal = day.meals.find((candidate) => candidate.mealId === mealId);
  const per100 = macrosOf(food.nutrientValue);
  const eaten = scaleMacros(per100, grams / 100);
  const kcal100 = formatWhole(language, per100.kcal);
  const eyebrow = meal
    ? t('nutritionDay.addFood.eyebrowMeal', { meal: mealTitle(t, meal), kcal: kcal100 })
    : t('nutritionDay.addFood.eyebrowOutside', { kcal: kcal100 });

  const change = (next: number) => {
    setGrams(Math.min(Math.max(next, STEP_GRAMS), OFF_PLAN_MAX_GRAMS));
    setFailure(null);
  };

  const submit = () => {
    setFailure(null);
    add.mutate(
      { entryId: newClientId(), food, amountGrams: grams, ...(meal ? { mealId: meal.mealId } : {}) },
      {
        // From a meal the stack is [meal, search, amount]; from the tab, search is the stack root, so leave the day stack.
        onSuccess: () => (fromMeal ? router.dismiss(2) : router.dismissTo('/nutrition')),
        onError: (error) => {
          const code = getTopLevelErrorCode(error);
          const next =
            code === MEAL_LOCKED || code === PAST_DAY_LOCKED
              ? 'locked'
              : code === DAY_LOG_VERSION_CONFLICT || getErrorStatus(error) === 409
                ? 'conflict'
                : getErrorStatus(error) === 404
                  ? 'missing'
                  : 'generic';
          setFailure(next);
          Alert.alert(
            t('nutritionTab.errors.toggleTitle'),
            next === 'locked' ? t('nutritionDay.errors.locked') : t(`nutritionTab.sheet.errors.${next}`),
          );
        },
      },
    );
  };

  return (
    <DetailLayout
      heroHeight={theme.sizes.recipeHero}
      imageUri={food.imageUrl}
      backLabel={t('onboarding.back')}
      onBack={onBack}
      title={t('nutritionDay.addFood.title')}
      footer={
        <Button
          label={t('nutritionDay.addFood.add')}
          variant="ink"
          size="full"
          icon={<SymbolView name="plus" weight="bold" tintColor={theme.colors.onAct} size={theme.sizes.mealStatusGlyph} />}
          disabled={add.isPending}
          onPress={submit}
          style={styles.add}
        />
      }
    >
      <View style={styles.title}>
        <Text variant="mixSectionLabel" color="mu">
          {eyebrow}
        </Text>
        <Text variant="mixH1" accessibilityRole="header">
          {foodSummaryName(food, language)}
        </Text>
      </View>

      <Stepper
        value={grams}
        unit={t('nutritionTab.sheet.unit')}
        canDecrement={grams > STEP_GRAMS}
        canIncrement={grams < OFF_PLAN_MAX_GRAMS}
        onDecrement={() => change(grams - STEP_GRAMS)}
        onIncrement={() => change(grams + STEP_GRAMS)}
      />

      <View style={styles.chips}>
        {QUICK_AMOUNTS.map((value) => (
          <Chip
            key={value}
            label={t('nutritionTab.sheet.quick', { value })}
            selected={grams === value}
            onPress={() => change(value)}
          />
        ))}
      </View>

      <View style={failure ? styles.failed : undefined}>
        <DetailCard>
          <View style={styles.totals}>
            <View style={styles.energy}>
              <Text variant="mixNum">{formatWhole(language, eaten.kcal)}</Text>
              <Text variant="mixSectionLabel" color="mu">
                {t('nutritionMeal.macros.kcal')}
              </Text>
            </View>
            <MacroRow macros={eaten} />
          </View>
        </DetailCard>
      </View>

      {failure ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {failure === 'locked' ? t('nutritionDay.errors.locked') : t(`nutritionTab.sheet.errors.${failure}`)}
        </Text>
      ) : null}
    </DetailLayout>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    title: {
      gap: theme.spacing.xs,
      paddingHorizontal: theme.spacing.xxs,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
    totals: {
      gap: theme.spacing.md,
    },
    energy: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    failed: {
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.redI,
    },
    add: {
      flex: 1,
    },
  });
