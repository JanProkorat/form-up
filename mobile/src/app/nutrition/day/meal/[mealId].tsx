import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { getErrorStatus } from '@/api/errors';
import { isItemEaten, isNutritionId, mealPhotos, planItemId } from '@/api/nutrition';
import type { NutritionMeal } from '@/api/nutrition';
import { BowlBadge } from '@/components/nutrition/day/BowlBadge';
import { RoundButton } from '@/components/nutrition/day/RoundButton';
import { mealTitle } from '@/components/nutrition/day/mealTitle';
import { toggleErrorText } from '@/components/nutrition/day/toggleError';
import { useMealDay } from '@/components/nutrition/day/useMealDay';
import { useNoteLabel } from '@/components/nutrition/day/useNoteLabel';
import { MacroStrip } from '@/components/nutrition/meal/MacroStrip';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { foodName, formatAmount, formatWhole } from '@/components/nutrition/meal/format';
import { MealPhotoViewer } from '@/components/nutrition/meals/MealPhotoViewer';
import type { ViewerPhoto } from '@/components/nutrition/meals/MealPhotoViewer';
import { MealStatusIcon } from '@/components/nutrition/meals/MealStatusIcon';
import { NoteBox } from '@/components/nutrition/meals/NoteBox';
import { mealMacros } from '@/components/nutrition/meals/model';
import { findLoggedMeal, weekdayName } from '@/components/nutrition/plan/model';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, SectionLabel } from '@/components/ui';
import { useLocalizedFoodNames } from '@/hooks/useLocalizedFoodNames';
import { useMealEaten } from '@/hooks/useMealEaten';
import { useMealItemEaten } from '@/hooks/useMealItemEaten';
import { useNutritionWeekPlan } from '@/hooks/useNutritionWeekPlan';
import { useRemoveOffPlanFood } from '@/hooks/useOffPlanFood';
import { useTodayMealActions } from '@/hooks/useTodayMealActions';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** One meal of the day: what it plans, tick per food, foods added outside the plan, photos, and "Ate it all". */
export default function MealScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ mealId?: string; date?: string }>();
  const mealId = typeof params.mealId === 'string' ? params.mealId : '';
  const date = typeof params.date === 'string' ? params.date : null;
  const weekPlan = useNutritionWeekPlan();
  const day = useMealDay(weekPlan.data?.days, date);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));

  const meal = isNutritionId(mealId) ? day.meals.find((candidate) => candidate.mealId === mealId) : undefined;

  if (!meal) {
    const pending = weekPlan.isPending;
    const failed = !pending && weekPlan.data === undefined;
    return (
      <DetailState
        kind={pending ? 'pending' : failed ? (isOfflineEmpty(weekPlan) ? 'offline' : 'error') : 'notFound'}
        title={failed ? t('nutritionTab.error.title') : t('nutritionDay.meal.notFoundTitle')}
        body={failed ? t('nutritionTab.error.body') : t('nutritionDay.meal.notFoundBody')}
        onBack={goBack}
        onRetry={() => void weekPlan.refetch()}
      />
    );
  }

  return <MealContent meal={meal} day={day} onBack={goBack} />;
}

type MealContentProps = {
  meal: NutritionMeal;
  day: ReturnType<typeof useMealDay>;
  onBack: () => void;
};

function MealContent({ meal, day, onBack }: MealContentProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const noteLabel = useNoteLabel();
  const { today, selected, isToday, logAvailable, todayLog, weekLog } = day;
  const mealEaten = useMealEaten(meal);
  const itemEaten = useMealItemEaten(meal);
  const removeOffPlan = useRemoveOffPlanFood();
  const { viewer, setViewer, askSource, openFood, openRecipe, addPhotoBusy } = useTodayMealActions(todayLog.data, today);
  // The row whose last save was refused; it keeps a red outline until the next attempt.
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const canLog = isToday && logAvailable;
  const entry = day.logEntryOf(meal.mealId);
  const eaten = day.isEaten(meal.mealId);
  const eatenIds = entry?.eatenItemIds ?? [];
  const title = mealTitle(t, meal);
  const dayNote = day.selectedDay?.day?.note;

  type Item = { key: string; itemId?: string; name: string; amount: string; note?: string; open?: () => void };
  const items: Item[] = [
    ...(meal.recipes ?? []).map((recipe, index): Item => {
      const recipeId = recipe.recipeId;
      const servings = recipe.servings ?? 1;
      const itemId = planItemId(recipe.itemId);
      return {
        key: `recipe-${recipeId ?? ''}-${index}`,
        itemId,
        name: recipe.recipeName ?? '',
        amount: t('nutritionPlan.amount.portions', { count: servings, value: formatAmount(language, servings) }),
        note: recipe.note?.trim() || undefined,
        open: recipeId
          ? () => openRecipe(recipeId, servings, canLog && itemId ? { mealId: meal.mealId, itemId } : undefined, meal.kind ?? undefined)
          : undefined,
      };
    }),
    ...(meal.foods ?? []).map((food, index): Item => {
      const itemId = planItemId(food.itemId);
      return {
        key: `food-${food.foodExternalId ?? ''}-${index}`,
        itemId,
        name: foodName(food, language),
        amount: t('nutritionPlan.amount.grams', { value: formatWhole(language, food.amountGrams ?? 0) }),
        note: food.note?.trim() || undefined,
        open: () =>
          openFood(food.foodExternalId, food.amountGrams, meal.kind, canLog && itemId ? { mealId: meal.mealId, itemId } : undefined),
      };
    }),
  ];
  const doneCount = items.filter((item) => item.itemId !== undefined && isItemEaten(eaten, eatenIds, item.itemId)).length;
  const metaParams = { day: weekdayName(language, selected), done: eaten ? items.length : doneCount, total: items.length };
  const meta = meal.time
    ? t('nutritionDay.meal.metaTime', { ...metaParams, time: meal.time })
    : t('nutritionDay.meal.meta', metaParams);

  // Foods the client added to this meal; they never change the eaten state or the ticks.
  const extras = isToday ? (todayLog.data?.offPlanFoods ?? []).filter((food) => food.mealId === meal.mealId) : [];
  const extraName = useLocalizedFoodNames(extras.map((food) => food.foodExternalId));

  const photos: ViewerPhoto[] = isToday
    ? mealPhotos(entry).map((photo) => ({ key: photo.blobUrl, uri: photo.displayUrl, note: photo.note, uploadedAt: photo.uploadedAt }))
    : (findLoggedMeal(weekLog.data, selected, meal.mealId)?.photos ?? [])
        .filter((photo) => Boolean(photo.blobUrl) && Boolean(photo.displayUrl))
        .map((photo) => ({ key: photo.blobUrl ?? '', uri: photo.displayUrl ?? '', note: photo.note, uploadedAt: photo.uploadedAt }));

  const tick = (item: Item) => {
    if (!item.itemId) return;
    setFailedKey(null);
    itemEaten.mutate(
      { itemId: item.itemId, eaten: !isItemEaten(eaten, eatenIds, item.itemId) },
      {
        onError: (error) => {
          setFailedKey(item.key);
          Alert.alert(t('nutritionTab.errors.toggleTitle'), toggleErrorText(t, error));
        },
      },
    );
  };

  const ateAll = () => {
    setFailedKey(null);
    mealEaten.mutate(!eaten, {
      onError: (error) => {
        setFailedKey('meal');
        Alert.alert(t('nutritionTab.errors.toggleTitle'), toggleErrorText(t, error));
      },
    });
  };

  const removeExtra = (entryId: string) => {
    setFailedKey(null);
    removeOffPlan.mutate(entryId, {
      onError: (error) => {
        setFailedKey(entryId);
        Alert.alert(
          t('nutritionTab.errors.toggleTitle'),
          getErrorStatus(error) === 409 ? t('nutritionDay.errors.locked') : t('nutritionDay.errors.remove'),
        );
      },
    });
  };

  const addFood = () =>
    router.push({ pathname: '/nutrition/day/add-food', params: { mealId: meal.mealId, from: 'meal' } });

  return (
    <View style={styles.root}>
      <Screen
        scroll
        gutter={theme.spacing.xl}
        topGap={theme.spacing.safeAreaGap}
        bottomInset={canLog ? theme.sizes.heroActionClearance : theme.spacing.xl}
        contentStyle={styles.content}
        header={<MixHeader title={title} backLabel={t('onboarding.back')} onBack={onBack} />}
      >
        <Card padded style={styles.hero}>
          <View style={styles.heroHead}>
            <BowlBadge />
            <Text variant="mixSectionLabel" color="mu" style={styles.rowName}>
              {meta}
            </Text>
          </View>
          <MacroStrip macros={mealMacros(meal)} />
        </Card>

        <NoteBox label={noteLabel} note={dayNote} />

        {items.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel>{t('nutritionDay.meal.items')}</SectionLabel>
            <Card style={styles.list}>
              {items.map((item, index) => {
                const itemDone = item.itemId !== undefined && isItemEaten(eaten, eatenIds, item.itemId);
                return (
                  <View
                    key={item.key}
                    style={[styles.row, index > 0 && styles.divider, failedKey === item.key && styles.failed]}
                  >
                    <Pressable
                      accessibilityRole={item.open ? 'link' : undefined}
                      accessibilityLabel={`${item.name}, ${item.amount}`}
                      disabled={!item.open}
                      onPress={item.open}
                      style={styles.rowMain}
                    >
                      <View style={styles.rowName}>
                        <Text variant="mixRowTitle" numberOfLines={2}>
                          {item.name}
                        </Text>
                        {item.note ? (
                          <Text variant="mixSub" color="mu">
                            {item.note}
                          </Text>
                        ) : null}
                      </View>
                      <Text variant="mixSectionLabel" color="mu" style={styles.amount}>
                        {item.amount}
                      </Text>
                    </Pressable>
                    <MealStatusIcon
                      size="item"
                      status={itemDone ? 'eaten' : 'pending'}
                      label={t(itemDone ? 'nutritionDay.meal.untick' : 'nutritionDay.meal.tick', { name: item.name })}
                      hidden={!canLog || !item.itemId}
                      onPress={() => tick(item)}
                    />
                  </View>
                );
              })}
            </Card>
          </View>
        ) : null}

        {extras.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel>{t('nutritionDay.meal.outside')}</SectionLabel>
            <Card style={styles.list}>
              {extras.map((food, index) => {
                const entryId = food.entryId;
                const name = extraName(food.foodExternalId, food.foodName ?? '');
                const amount = t('nutritionTab.offPlan.amount', {
                  grams: formatWhole(language, food.amountGrams ?? 0),
                  kcal: formatWhole(language, food.kcal ?? 0),
                });
                return (
                  <View
                    key={entryId ?? `${food.foodExternalId ?? ''}-${index}`}
                    style={[styles.row, index > 0 && styles.divider, entryId !== undefined && failedKey === entryId && styles.failed]}
                  >
                    <Pressable
                      accessibilityRole={food.foodExternalId ? 'link' : undefined}
                      accessibilityLabel={`${name}, ${amount}`}
                      disabled={!food.foodExternalId}
                      onPress={() => openFood(food.foodExternalId)}
                      style={styles.rowMain}
                    >
                      <Text variant="mixRowTitle" numberOfLines={2} style={styles.rowName}>
                        {name}
                      </Text>
                      <Text variant="mixSectionLabel" color="mu" style={styles.amount}>
                        {amount}
                      </Text>
                    </Pressable>
                    {entryId ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('nutritionDay.meal.removeFood', { name })}
                        disabled={removeOffPlan.isPending && removeOffPlan.variables === entryId}
                        hitSlop={theme.spacing.xxs}
                        onPress={() => removeExtra(entryId)}
                        style={styles.remove}
                      >
                        <SymbolView name="xmark" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.mealMissedGlyph} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </Card>
          </View>
        ) : null}

        {photos.length > 0 || (isToday && logAvailable) ? (
          <View style={styles.section}>
            <SectionLabel>{t('nutritionDay.meal.photos')}</SectionLabel>
            <View style={styles.photos}>
              {photos.map((photo, index) => (
                <Pressable
                  key={photo.key}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t('nutritionPlan.photo.open', { meal: title, index: index + 1, count: photos.length })}
                  onPress={() => setViewer({ mealId: meal.mealId, index })}
                >
                  <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityIgnoresInvertColors />
                </Pressable>
              ))}
              {isToday && logAvailable ? (
                <RoundButton
                  symbol="camera"
                  label={t('nutritionPlan.photo.add', { meal: title })}
                  busy={addPhotoBusy(meal.mealId)}
                  onPress={() => askSource(meal)}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        <MealPhotoViewer
          title={title}
          photos={photos}
          index={viewer && photos.length > 0 ? Math.min(viewer.index, photos.length - 1) : null}
          onIndexChange={(index) => setViewer((current) => (current ? { ...current, index } : current))}
          onClose={() => setViewer(null)}
        />
      </Screen>
      {canLog ? (
        <View style={[styles.footer, { bottom: insets.bottom + theme.spacing.xxl }, failedKey === 'meal' && styles.failedFooter]}>
          <RoundButton symbol="plus" tone="soft" size="large" label={t('nutritionDay.meal.addFood', { meal: title })} onPress={addFood} />
          {items.length > 0 || eaten ? (
            <Button
              label={eaten ? t('nutritionMeal.markEaten.undo') : t('nutritionDay.meal.ateAll')}
              variant={eaten ? 'soft' : 'ink'}
              size="full"
              icon={<SymbolView name="checkmark" weight="bold" tintColor={eaten ? theme.colors.ink : theme.colors.onAct} size={theme.sizes.mealStatusGlyph} />}
              disabled={mealEaten.isPending}
              onPress={ateAll}
              style={styles.ateAll}
            />
          ) : null}
        </View>
      ) : null}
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
    hero: {
      gap: theme.spacing.md,
    },
    heroHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    amount: {
      flexShrink: 0,
      textAlign: 'right',
    },
    section: {
      gap: theme.spacing.sm,
    },
    list: {
      paddingHorizontal: theme.spacing.cardInset,
    },
    row: {
      minHeight: theme.sizes.mixRow,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      borderRadius: theme.radii.field,
      borderWidth: theme.sizes.selectionRing,
      borderColor: 'transparent',
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    failed: {
      borderColor: theme.colors.redI,
    },
    failedFooter: {
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.redI,
    },
    rowMain: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    rowName: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    remove: {
      width: theme.sizes.mealStatus,
      height: theme.sizes.mealStatus,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
    },
    photos: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    photo: {
      width: theme.sizes.mixButtonFull,
      height: theme.sizes.mixButtonFull,
      borderRadius: theme.radii.field,
    },
    footer: {
      position: 'absolute',
      left: theme.spacing.xl,
      right: theme.spacing.xl,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    ateAll: {
      flex: 1,
    },
  });
