import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { GestureDetector } from 'react-native-gesture-handler';
import Reanimated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { FullPlanWeek, GetFullPlanResponse } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { isMealPartlyEaten } from '@/api/nutrition';
import type { NutritionMeal } from '@/api/nutrition';
import { DayCard } from '@/components/nutrition/plan/DayCard';
import { DayNote } from '@/components/nutrition/plan/DayNote';
import { PlanMealRow } from '@/components/nutrition/plan/PlanMealRow';
import type { PlanMealStatus } from '@/components/nutrition/plan/PlanMealRow';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { MixHeader } from '@/components/MixHeader';
import { RoundIconButton } from '@/components/nutrition/plan/RoundIconButton';
import { WeekCard } from '@/components/nutrition/plan/WeekCard';
import type { DayProgress } from '@/components/nutrition/plan/WeekCard';
import {
  dayMeals,
  eatenMacros,
  dayPlannedTargets,
  findLoggedMeal,
  formatRange,
  isPlanFinished,
  isReadOnlyPlan,
  isoDay,
  localToday,
  mealMacros,
  mealStatus,
  parsePlanIdParam,
  weekDays,
  weekPhase,
} from '@/components/nutrition/plan/model';
import { dayWithinWeek } from '@/components/nutrition/week/model';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useFullNutritionPlan } from '@/hooks/useFullNutritionPlan';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import type { SwipeDirection } from '@/hooks/useHorizontalSwipe';
import { useNutritionDayLog } from '@/hooks/useNutritionDayLog';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Weekday name without the date, in the app language. */
const weekdayLong = (language: string, iso: string): string =>
  new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

const toPlanStatus = (status: ReturnType<typeof mealStatus>): PlanMealStatus =>
  status === 'eaten' || status === 'partial' || status === 'missed' ? status : 'pending';

/** One published week of the plan, read-only: browse its days and see what was eaten. */
export default function NutritionPlanWeekScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ weekNumber?: string; day?: string; planId?: string }>();
  const weekNumber = Number.parseInt(typeof params.weekNumber === 'string' ? params.weekNumber : '', 10);
  const planParam = parsePlanIdParam(params.planId);
  const planId = planParam.kind === 'valid' ? planParam.planId : undefined;
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/nutrition/plan', params: planId ? { planId } : {} });

  if (planParam.kind === 'invalid') {
    return (
      <PlanState
        kind="empty"
        title={t('nutritionPlan.empty.title')}
        body={t('nutritionPlan.empty.body')}
        screenTitle={t('nutritionPlan.title')}
        onBack={goBack}
      />
    );
  }
  return (
    <WeekLoader
      planId={planId}
      weekNumber={weekNumber}
      initialDay={typeof params.day === 'string' ? params.day : undefined}
      onBack={goBack}
    />
  );
}

type WeekLoaderProps = {
  planId: string | undefined;
  weekNumber: number;
  initialDay: string | undefined;
  onBack: () => void;
};

function WeekLoader({ planId, weekNumber, initialDay, onBack: goBack }: WeekLoaderProps) {
  const { t } = useTranslation();
  const plan = useFullNutritionPlan(planId);
  const screenTitle = Number.isFinite(weekNumber) ? t('nutritionPlan.plan.week', { week: weekNumber }) : t('nutritionPlan.title');

  if (plan.isPending) {
    return <PlanState kind="pending" screenTitle={screenTitle} onBack={goBack} />;
  }
  if (isOfflineEmpty(plan)) {
    return <PlanState kind="offline" screenTitle={screenTitle} onBack={goBack} />;
  }
  if (showsError(plan) || !plan.data) {
    const missing = getErrorStatus(plan.error) === 404;
    return (
      <PlanState
        kind={missing ? 'empty' : 'error'}
        title={missing ? t('nutritionPlan.empty.title') : t('nutritionPlan.error.title')}
        body={missing ? t('nutritionPlan.empty.body') : t('nutritionPlan.error.body')}
        screenTitle={screenTitle}
        onBack={goBack}
        onRetry={() => void plan.refetch()}
      />
    );
  }
  const week = (plan.data.weeks ?? []).find((candidate) => candidate.weekNumber === weekNumber);
  if (!week) {
    return (
      <PlanState
        kind="empty"
        title={t('nutritionPlan.week.notFound.title')}
        body={t('nutritionPlan.week.notFound.body')}
        screenTitle={screenTitle}
        onBack={goBack}
      />
    );
  }
  return <WeekContent plan={plan.data} planId={planId} week={week} initialDay={initialDay} onBack={goBack} />;
}

type WeekContentProps = {
  plan: GetFullPlanResponse;
  /** The `planId` route param when the plan was opened by id. */
  planId: string | undefined;
  week: FullPlanWeek;
  /** The `day` route param, unvalidated; it is used only when it is a date of this week. */
  initialDay: string | undefined;
  onBack: () => void;
};

function WeekContent({ plan, planId, week, initialDay, onBack }: WeekContentProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const language = i18n.language;

  const weekNumber = week.weekNumber ?? 1;
  const weekStart = isoDay(week.weekStartDate);
  const weekEnd = isoDay(week.weekEndDate);
  const days = weekDays(week);
  const readOnly = isReadOnlyPlan(plan, planId !== undefined);
  // A browse-only plan has no week log to fetch; its eaten state comes from the plan's own eaten-meal set.
  const log = useNutritionDayLog(readOnly ? undefined : weekStart);
  const eatenIds = useMemo(() => new Set(plan.eatenMealIds ?? []), [plan.eatenMealIds]);
  const eatenItemIdsByMeal = plan.eatenItemIdsByMeal;

  // The server knows the client's local today; the device date only stands in until the log is loaded.
  const today = isoDay(log.data?.today) || localToday();
  const defaultDate =
    dayWithinWeek(days, initialDay) ?? (days.some(({ date }) => date === today) ? today : weekStart);
  const [picked, setPicked] = useState<{ weekNumber: number; date: string } | null>(null);
  const selected = picked && picked.weekNumber === weekNumber ? picked.date : defaultDate;
  const selectedDay = days.find(({ date }) => date === selected);
  const meals = dayMeals(selectedDay?.day);

  const logAvailable = readOnly || log.data !== undefined;
  const planFinished = isPlanFinished(plan);
  const isEaten = (date: string, mealId: string) =>
    readOnly ? eatenIds.has(mealId) : findLoggedMeal(log.data, date, mealId)?.eaten === true;
  // Ticked items of a meal: the plan's own map for a browse-only plan, the week log otherwise.
  const eatenItemIdsOf = (date: string, mealId: string): string[] =>
    (readOnly ? eatenItemIdsByMeal?.[mealId] : findLoggedMeal(log.data, date, mealId)?.eatenItemIds) ?? [];

  const progress: Record<string, DayProgress> = {};
  let totalMeals = 0;
  let eatenMeals = 0;
  for (const { date, day } of days) {
    const planned = dayMeals(day);
    const eaten = planned.filter((meal) => isEaten(date, meal.mealId)).length;
    progress[date] = { eaten, total: planned.length };
    totalMeals += planned.length;
    eatenMeals += eaten;
  }
  const dayProgress = progress[selected] ?? { eaten: 0, total: 0 };

  const weeks = plan.weeks ?? [];
  const neighbour = (offset: number) => weeks.find((candidate) => candidate.weekNumber === weekNumber + offset);
  /** Opens another week; `day` picks the day to land on, otherwise the week's own default applies. */
  const goToWeek = (target: FullPlanWeek | undefined, day?: string) => {
    if (!target) return;
    const targetNumber = target.weekNumber ?? 1;
    setPicked(day ? { weekNumber: targetNumber, date: day } : null);
    // Same screen instance, new params: the swipe's slide-in then plays on the content that is already mounted.
    router.setParams({ weekNumber: String(targetNumber), day, ...(planId ? { planId } : {}) });
  };
  const previous = neighbour(-1);
  const next = neighbour(1);

  // Past the first or last day of the week the swipe continues into the neighbouring week, when there is one.
  const swipeDay = (direction: SwipeDirection) => {
    const index = days.findIndex(({ date }) => date === selected);
    const step = direction === 'next' ? 1 : -1;
    const inWeek = days[index + step];
    if (inWeek) {
      setPicked({ weekNumber, date: inWeek.date });
      return;
    }
    const target = direction === 'next' ? next : previous;
    if (!target) return;
    const targetDays = weekDays(target);
    const landing = direction === 'next' ? targetDays[0] : targetDays[targetDays.length - 1];
    goToWeek(target, landing?.date);
  };
  const dayIndex = days.findIndex(({ date }) => date === selected);
  const daySwipe = useHorizontalSwipe({
    onSwipe: swipeDay,
    canGoPrevious: dayIndex > 0 || previous !== undefined,
    canGoNext: (dayIndex >= 0 && dayIndex < days.length - 1) || next !== undefined,
    contentKey: `${weekNumber}-${selected}`,
  });

  const hideEatenState = selected > today;
  const finished =
    logAvailable && weekPhase(week, today) === 'past'
      ? {
          range: formatRange(language, weekStart, weekEnd),
          percent: totalMeals > 0 ? Math.round((eatenMeals / totalMeals) * 100) : 0,
        }
      : undefined;

  const mealTitle = (meal: NutritionMeal): string =>
    meal.name || (meal.kind ? t(`nutritionMeal.kind.${meal.kind}`) : t('nutritionMeal.title'));

  /** A meal opens its first recipe, or else its first food; one with neither stays a plain row. */
  const openerOf = (meal: NutritionMeal): (() => void) | undefined => {
    const recipe = (meal.recipes ?? []).find((candidate) => candidate.recipeId);
    if (recipe?.recipeId) {
      const recipeId = recipe.recipeId;
      return () =>
        router.push({
          pathname: '/nutrition/recipe/[recipeId]',
          params: { recipeId, servings: String(recipe.servings ?? 1), ...(meal.kind ? { meal: meal.kind } : {}) },
        });
    }
    const food = (meal.foods ?? []).find((candidate) => candidate.foodExternalId);
    if (food?.foodExternalId) {
      const foodId = food.foodExternalId;
      return () =>
        router.push({
          pathname: '/nutrition/food/[foodId]',
          params: { foodId, grams: String(food.amountGrams ?? 0), ...(meal.kind ? { meal: meal.kind } : {}) },
        });
    }
    return undefined;
  };

  const note = selectedDay?.day?.note?.trim();
  const dayName = weekdayLong(language, selected);
  const isToday = selected === today;
  const eatenTotals = eatenMacros(meals, (meal) => ({
    eaten: isEaten(selected, meal.mealId),
    itemIds: eatenItemIdsOf(selected, meal.mealId),
  }));
  const targetKcal = dayPlannedTargets(meals).dailyKcal;

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader
        title={t('nutritionPlan.plan.week', { week: weekNumber })}
        backLabel={t('onboarding.back')}
        onBack={onBack}
        trailing={
          <>
            <RoundIconButton
              symbol="chevron.left"
              label={t('nutritionPlan.week.previous')}
              disabled={!previous}
              onPress={() => goToWeek(previous)}
            />
            <RoundIconButton
              symbol="chevron.right"
              label={t('nutritionPlan.week.next')}
              disabled={!next}
              onPress={() => goToWeek(next)}
            />
          </>
        }
      />

      <WeekCard
        days={days}
        selected={selected}
        today={today}
        progress={progress}
        target={plan.globalSettings?.dailyKcal}
        finished={finished}
        onSelect={(date) => setPicked({ weekNumber, date })}
      />

      <GestureDetector gesture={daySwipe.gesture}>
        <Reanimated.View style={[styles.day, daySwipe.style]}>
          <DayCard
            title={isToday ? t('nutritionLibrary.week.dayToday', { day: dayName }) : dayName}
            eatenMeals={dayProgress.eaten}
            totalMeals={logAvailable ? dayProgress.total : 0}
            eaten={eatenTotals}
            targetKcal={targetKcal}
          >
            {showsError(log) ? (
              <Text variant="mixSub" color="mu" accessibilityRole="button" onPress={() => void log.refetch()}>
                {`${t('nutritionPlan.week.logError')} ${t('nutritionPlan.retry')}`}
              </Text>
            ) : null}
            {meals.length === 0 ? (
              <Text variant="mixSub" color="mu" style={styles.empty}>
                {t('nutritionPlan.week.noMeals')}
              </Text>
            ) : (
              meals.map((meal, index) => (
                <PlanMealRow
                  key={`${weekNumber}-${selected}-${meal.mealId}`}
                  title={mealTitle(meal)}
                  kcal={mealMacros(meal).kcal}
                  status={toPlanStatus(
                    mealStatus({
                      eaten: isEaten(selected, meal.mealId),
                      partial: isMealPartlyEaten(
                        readOnly
                          ? { eatenItemIds: eatenItemIdsOf(selected, meal.mealId) }
                          : findLoggedMeal(log.data, selected, meal.mealId),
                        isEaten(selected, meal.mealId),
                      ),
                      logAvailable,
                      date: selected,
                      today,
                      planFinished,
                    }),
                  )}
                  hideStatus={hideEatenState}
                  divider={index > 0}
                  onPress={openerOf(meal)}
                />
              ))
            )}
          </DayCard>
          {note ? (
            <DayNote
              label={t('nutritionLibrary.week.noteFor', { day: isToday ? t('nutritionLibrary.week.today') : dayName })}
              note={note}
            />
          ) : null}
        </Reanimated.View>
      </GestureDetector>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
    },
    day: {
      gap: theme.spacing.lg,
    },
    empty: {
      paddingVertical: theme.spacing.xl,
      textAlign: 'center',
    },
  });
