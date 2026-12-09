import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Allergen } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { RoundIconButton, ScreenBar } from '@/components/nutrition/plan/ScreenBar';
import { RecipeCard } from '@/components/nutrition/recipes/RecipeCard';
import { RecipeFiltersSheet } from '@/components/nutrition/recipes/RecipeFiltersSheet';
import { RecipeGroupHeader } from '@/components/nutrition/recipes/RecipeGroupHeader';
import { RecipeSearchButton } from '@/components/nutrition/recipes/RecipeSearchButton';
import { RecipesState } from '@/components/nutrition/recipes/RecipesState';
import { filterRecipes, groupByPlan, toRows } from '@/components/nutrition/recipes/model';
import type { RecipeFilters, RecipeRow } from '@/components/nutrition/recipes/model';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Chip } from '@/components/ui';
import { useClientRecipes } from '@/hooks/useClientRecipes';
import { useFullNutritionPlan } from '@/hooks/useFullNutritionPlan';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const NO_ALLERGENS: readonly Allergen[] = [];

/** Recipes of the current plan, or of all the client's plans grouped by plan. `?view=all` opens the latter. */
export default function NutritionRecipesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ view?: string }>();

  const linkedAll = params.view === 'all';
  const [allPlans, setAllPlans] = useState(linkedAll);
  const [seenLink, setSeenLink] = useState(linkedAll);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [meals, setMeals] = useState<RecipeFilters['meals']>([]);
  const [diets, setDiets] = useState<RecipeFilters['diets']>([]);
  const [maxMinutes, setMaxMinutes] = useState<number | undefined>(undefined);
  // Until the client touches the allergen tiles, the profile's allergens are the preselection.
  const [pickedAllergens, setPickedAllergens] = useState<readonly Allergen[] | undefined>(undefined);

  // A new deep link (?view=) wins over the switch the user last set.
  if (seenLink !== linkedAll) {
    setSeenLink(linkedAll);
    setAllPlans(linkedAll);
  }

  const plan = useFullNutritionPlan();
  const planId = plan.data?.planId;
  const planScope = !allPlans;
  const recipes = useClientRecipes(planScope ? planId : undefined, planScope ? Boolean(planId) : true);

  const items = useMemo(() => recipes.data?.items ?? [], [recipes.data]);
  const profileAllergens = recipes.data?.profileAllergens ?? NO_ALLERGENS;
  const allergens = pickedAllergens ?? profileAllergens;
  const filters: RecipeFilters = { meals, diets, allergens, maxMinutes, query: searchOpen ? query : '' };
  const filtered = filterRecipes(items, filters);
  const rows = useMemo(() => toRows(filtered, !planScope), [filtered, planScope]);
  const activeCount = meals.length + diets.length + allergens.length + (maxMinutes === undefined ? 0 : 1);

  const applyFilters = (next: RecipeFilters) => {
    setMeals(next.meals);
    setDiets(next.diets);
    setPickedAllergens(next.allergens);
    setMaxMinutes(next.maxMinutes);
  };
  const clearFilters = () => applyFilters({ meals: [], diets: [], allergens: [], maxMinutes: undefined, query: '' });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };
  const openRecipe = (recipeId: string | undefined) => {
    if (!recipeId) return;
    router.push({ pathname: '/nutrition/recipe/[recipeId]', params: { recipeId } });
  };

  const noPlan = (
    <RecipesState
      kind="message"
      title={t('nutritionRecipes.noPlan.title')}
      body={t('nutritionRecipes.noPlan.body')}
      actionLabel={t('nutritionRecipes.noPlan.action')}
      onAction={() => setAllPlans(true)}
    />
  );

  const body = (() => {
    if (planScope && plan.isPending) return <RecipesState kind="pending" />;
    if (planScope && isOfflineEmpty(plan)) return <RecipesState kind="offline" />;
    if (planScope && (showsError(plan) || !plan.data)) {
      if (getErrorStatus(plan.error) === 404) return noPlan;
      return (
        <RecipesState
          kind="message"
          title={t('nutritionRecipes.error.title')}
          body={t('nutritionRecipes.error.body')}
          actionLabel={t('nutritionRecipes.retry')}
          onAction={() => void plan.refetch()}
        />
      );
    }
    if (recipes.isPending) return <RecipesState kind="pending" />;
    if (isOfflineEmpty(recipes)) return <RecipesState kind="offline" />;
    if (showsError(recipes)) {
      if (planScope && getErrorStatus(recipes.error) === 404) return noPlan;
      return (
        <RecipesState
          kind="message"
          title={t('nutritionRecipes.error.title')}
          body={t('nutritionRecipes.error.body')}
          actionLabel={t('nutritionRecipes.retry')}
          onAction={() => void recipes.refetch()}
        />
      );
    }
    if (items.length === 0) {
      return (
        <RecipesState kind="message" title={t('nutritionRecipes.empty.title')} body={t('nutritionRecipes.empty.body')} />
      );
    }
    return null;
  })();

  const summary = planScope
    ? t('nutritionRecipes.summaryPlan', {
        recipes: t('nutritionRecipes.recipes', { count: filtered.length }),
        plan: plan.data?.planName ?? '',
        week: filtered.filter((item) => item.isThisWeek).length,
      })
    : t('nutritionRecipes.summaryAll', {
        recipes: t('nutritionRecipes.recipes', { count: filtered.length }),
        plans: t('nutritionRecipes.plans', { count: groupByPlan(filtered).length }),
      });

  const renderRow = ({ item }: { item: RecipeRow }) => {
    if (item.type === 'header') return <RecipeGroupHeader group={item.group} />;
    const [first, second] = item.items;
    return (
      <View style={styles.pair}>
        <RecipeCard recipe={first} showThisWeek={planScope} onPress={() => openRecipe(first.recipeId)} />
        {second ? (
          <RecipeCard recipe={second} showThisWeek={planScope} onPress={() => openRecipe(second.recipeId)} />
        ) : (
          <View style={styles.spacer} />
        )}
      </View>
    );
  };

  const activeChips = [
    ...meals.map((meal) => ({
      key: `m-${meal}`,
      label: t(`nutritionRecipes.chips.${meal}`),
      remove: () => setMeals(meals.filter((entry) => entry !== meal)),
    })),
    ...diets.map((diet) => ({
      key: `d-${diet}`,
      label: t(`nutritionLibrary.filters.dietNames.${diet}`),
      remove: () => setDiets(diets.filter((entry) => entry !== diet)),
    })),
    ...allergens.map((allergen) => ({
      key: `a-${allergen}`,
      label: t('nutritionLibrary.filters.without', { name: t(`nutritionFood.allergenNames.${allergen}`) }),
      remove: () => setPickedAllergens(allergens.filter((entry) => entry !== allergen)),
    })),
    ...(maxMinutes === undefined
      ? []
      : [
          {
            key: 't',
            label: t('nutritionLibrary.filters.upTo', { value: maxMinutes }),
            remove: () => setMaxMinutes(undefined),
          },
        ]),
  ];

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} contentStyle={styles.content}>
      <ScreenBar
        title={t('nutritionRecipes.title')}
        backLabel={t('nutritionRecipes.back')}
        onBack={goBack}
        trailing={
          <Button
            label={
              activeCount > 0
                ? t('nutritionLibrary.filters.buttonCount', { count: activeCount })
                : t('nutritionLibrary.filters.button')
            }
            size="small"
            onPress={() => setSheetOpen(true)}
          />
        }
      />
      {body ?? (
        <>
          {activeChips.length > 0 ? (
            <View style={styles.chips}>
              {activeChips.map((chip) => (
                <Chip key={chip.key} label={chip.label} selected size="small" onPress={chip.remove} />
              ))}
            </View>
          ) : null}
          <FlatList
            data={rows}
            keyExtractor={(row) => row.key}
            renderItem={renderRow}
            ListHeaderComponent={
              <Text variant="mixSectionLabel" color="mu" style={styles.summary}>
                {summary}
              </Text>
            }
            ListEmptyComponent={
              <RecipesState
                kind="message"
                title={t('nutritionRecipes.noMatch.title')}
                body={t('nutritionRecipes.noMatch.body')}
              />
            }
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.list}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + theme.sizes.searchFab + theme.spacing.huge }]}
          />
          <RecipeSearchButton
            open={searchOpen}
            value={query}
            onChangeText={setQuery}
            onOpen={() => setSearchOpen(true)}
            onClose={closeSearch}
          />
        </>
      )}
      <RecipeFiltersSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={applyFilters}
        onlyInPlan={planScope}
        canLimitToPlan={Boolean(planId)}
        onToggleOnlyInPlan={(value) => setAllPlans(!value)}
        profileAllergens={profileAllergens}
        resultCount={filtered.length}
        onClear={clearFilters}
      />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    list: {
      flex: 1,
    },
    listContent: {
      gap: theme.spacing.md,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
    summary: {
      paddingHorizontal: theme.spacing.xxs,
    },
    pair: {
      flexDirection: 'row',
      gap: theme.spacing.xl,
    },
    spacer: {
      flex: 1,
    },
  });
