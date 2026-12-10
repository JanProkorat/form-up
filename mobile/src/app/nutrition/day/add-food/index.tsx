import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { FOOD_SEARCH_MIN_LENGTH, foodSummaryName } from '@/api/foods';
import type { TodayOffPlanFoodDto } from '@/api/generated';
import { FoodSearchField } from '@/components/nutrition/day/FoodSearchField';
import { mealTitle } from '@/components/nutrition/day/mealTitle';
import { useMealDay } from '@/components/nutrition/day/useMealDay';
import { formatWhole } from '@/components/nutrition/meal/format';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, Chip, ListRow, SectionLabel } from '@/components/ui';
import { useFoodSearch } from '@/hooks/useFoodSearch';
import { useLocalizedFoodNames } from '@/hooks/useLocalizedFoodNames';
import { useNutritionWeekPlan } from '@/hooks/useNutritionWeekPlan';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Today's off-plan foods, newest first, one row per food. */
const recentFoods = (foods: TodayOffPlanFoodDto[]): TodayOffPlanFoodDto[] => {
  const seen = new Set<string>();
  return [...foods]
    .reverse()
    .filter((food) => {
      const id = food.foodExternalId;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
};

/** Add food, step one: pick the meal it goes to, then a recent food or search for one. */
export default function AddFoodSearchScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const params = useLocalSearchParams<{ mealId?: string; from?: string }>();
  const weekPlan = useNutritionWeekPlan();
  const day = useMealDay(weekPlan.data?.days, null);
  const [term, setTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const { query, active } = useFoodSearch(term);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));

  const meals = day.meals;
  const requested = typeof params.mealId === 'string' ? params.mealId : undefined;
  const fallback =
    meals.find((meal) => meal.mealId === requested) ?? meals.find((meal) => !day.isEaten(meal.mealId)) ?? meals[0];
  const chosen = meals.find((meal) => meal.mealId === picked) ?? fallback;

  const openAmount = (foodId: string | undefined) => {
    if (!foodId) return;
    router.push({
      pathname: '/nutrition/day/add-food/[foodId]',
      params: { foodId, ...(chosen ? { mealId: chosen.mealId } : {}), ...(params.from === 'meal' ? { from: 'meal' } : {}) },
    });
  };

  const openOwnFood = () => {
    router.push({
      pathname: '/nutrition/day/add-food/own',
      params: { ...(chosen ? { mealId: chosen.mealId } : {}), ...(params.from === 'meal' ? { from: 'meal' } : {}) },
    });
  };

  const results =(query.data?.foods ?? []).filter((item) => Boolean(item.foodId));
  const searchActive = term.trim().length > 0;
  const recent = recentFoods(day.todayLog.data?.offPlanFoods ?? []);
  const recentName = useLocalizedFoodNames(recent.map((food) => food.foodExternalId));

  return (
    <View style={styles.root}>
      <Screen
        scroll
        gutter={theme.spacing.xl}
        bottomInset={theme.sizes.searchFab + theme.spacing.huge}
        contentStyle={styles.content}
        header={<MixHeader title={t('nutritionDay.addFood.title')} backLabel={t('onboarding.back')} onBack={goBack} />}
      >
        {meals.length > 0 ? (
          <View style={styles.chips}>
            {meals.map((meal) => (
              <Chip
                key={meal.mealId}
                label={mealTitle(t, meal)}
                selected={meal.mealId === chosen?.mealId}
                onPress={() => setPicked(meal.mealId)}
              />
            ))}
          </View>
        ) : null}

        {/* Above the lists so its position does not move with the recent foods or search results. */}
        <Pressable
          accessibilityRole="button"
          onPress={openOwnFood}
          style={({ pressed }) => [styles.own, pressed && styles.pressed]}
        >
          <SymbolView name="plus" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixStepperGlyph} />
          <Text variant="mixRowTitle" color="mu">
            {t('nutritionDay.addFood.ownFood')}
          </Text>
        </Pressable>

        {searchActive ? (
          <View style={styles.section}>
            {term.trim().length < FOOD_SEARCH_MIN_LENGTH ? (
              <Text variant="mixSub" color="mu">
                {t('nutritionTab.sheet.hint', { min: FOOD_SEARCH_MIN_LENGTH })}
              </Text>
            ) : !active || query.isPending ? (
              <ActivityIndicator color={theme.colors.mu} />
            ) : query.isError ? (
              <View style={styles.errorRow}>
                <Text variant="mixSub" color="mu" style={styles.grow}>
                  {t('nutritionTab.sheet.searchError')}
                </Text>
                <Text variant="mixSubStrong" accessibilityRole="button" onPress={() => void query.refetch()}>
                  {t('nutritionTab.retry')}
                </Text>
              </View>
            ) : results.length === 0 ? (
              <Text variant="mixSub" color="mu">
                {t('nutritionTab.sheet.noResults')}
              </Text>
            ) : (
              <>
                <SectionLabel>{t('nutritionTab.sheet.results', { count: results.length })}</SectionLabel>
                <Card>
                  {results.map((item, index) => (
                    <ListRow
                      key={item.foodId}
                      icon="fork.knife"
                      iconTone="nutrition"
                      title={foodSummaryName(item, i18n.language)}
                      subtitle={t('nutritionTab.sheet.per100', { value: formatWhole(i18n.language, item.nutrientValue?.kcal ?? 0) })}
                      divider={index > 0}
                      onPress={() => openAmount(item.foodId)}
                    />
                  ))}
                </Card>
              </>
            )}
          </View>
        ) : recent.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel>{t('nutritionDay.addFood.recent')}</SectionLabel>
            <Card>
              {recent.map((food, index) => (
                <ListRow
                  key={food.foodExternalId}
                  icon="clock"
                  iconTone="nutrition"
                  title={recentName(food.foodExternalId, food.foodName ?? '')}
                  subtitle={t('nutritionTab.offPlan.amount', {
                    grams: formatWhole(i18n.language, food.amountGrams ?? 0),
                    kcal: formatWhole(i18n.language, food.kcal ?? 0),
                  })}
                  divider={index > 0}
                  onPress={() => openAmount(food.foodExternalId)}
                />
              ))}
            </Card>
          </View>
        ) : null}
      </Screen>

      <FoodSearchField
        open={searching}
        value={term}
        onChangeText={setTerm}
        onOpen={() => setSearching(true)}
        onClose={() => {
          setSearching(false);
          setTerm('');
        }}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    content: {
      gap: theme.spacing.xl,
    },
    section: {
      gap: theme.spacing.sm,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    grow: {
      flex: 1,
    },
    own: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xl,
      minHeight: theme.sizes.slotMin,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.selectionRing,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
