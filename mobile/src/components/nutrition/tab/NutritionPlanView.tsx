import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { GestureDetector } from 'react-native-gesture-handler';
import Reanimated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { getErrorStatus } from '@/api/errors';
import type { GetWeekPlanResponse } from '@/api/generated';
import { useMealDay } from '@/components/nutrition/day/useMealDay';
import { useNoteLabel } from '@/components/nutrition/day/useNoteLabel';
import { mealTitle } from '@/components/nutrition/day/mealTitle';
import { Timeline } from '@/components/nutrition/day/Timeline';
import type { TimelineRow } from '@/components/nutrition/day/Timeline';
import { formatWhole } from '@/components/nutrition/meal/format';
import { NoteBox } from '@/components/nutrition/meals/NoteBox';
import { mealMacros } from '@/components/nutrition/meals/model';
import { KcalLeftCard } from '@/components/nutrition/tab/KcalLeftCard';
import { OffPlanGroup } from '@/components/nutrition/tab/OffPlanGroup';
import { WeekStrip } from '@/components/nutrition/tab/WeekStrip';
import { SyncNoticeCard } from '@/components/offline/SyncNoticeCard';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import type { SwipeDirection } from '@/hooks/useHorizontalSwipe';
import { useTodayMealActions } from '@/hooks/useTodayMealActions';
import { showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type NutritionPlanViewProps = { week: GetWeekPlanResponse };

/** The published plan on the Nutrition tab: the week strip, the day's headline card, its meals and off-plan food. */
export function NutritionPlanView({ week }: NutritionPlanViewProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const noteLabel = useNoteLabel();
  const [picked, setPicked] = useState<string | null>(null);
  const day = useMealDay(week.days, picked);
  const { today, days, selected, selectedDay, meals, phase, isToday, todayLog, weekLog, logAvailable } = day;

  // Swiping the day content moves one day within this week, like the plan week screen.
  const dayIndex = days.findIndex(({ date }) => date === selected);
  const swipeDay = (direction: SwipeDirection) => {
    const target = days[dayIndex + (direction === 'next' ? 1 : -1)];
    if (target) setPicked(target.date);
  };
  const daySwipe = useHorizontalSwipe({
    onSwipe: swipeDay,
    canGoPrevious: dayIndex > 0,
    canGoNext: dayIndex >= 0 && dayIndex < days.length - 1,
    contentKey: selected,
  });

  const { removeOffPlan, openFood, removeEntry } = useTodayMealActions(todayLog.data, today);
  const logFailed = isToday ? showsError(todayLog) : showsError(weekLog);
  // Foods linked to a meal live on that meal's screen; only the unlinked ones are listed here.
  const offPlan = isToday ? (todayLog.data?.offPlanFoods ?? []).filter((entry) => !entry.mealId) : [];
  const mealsEaten = meals.filter((meal) => day.isEaten(meal.mealId)).length;
  const firstPending = isToday && logAvailable ? meals.find((meal) => !day.isEaten(meal.mealId)) : undefined;

  const rows: TimelineRow[] = meals.map((meal) => {
    const status = day.statusOf(meal);
    const kcal = t('nutritionPlan.meal.kcal', { value: formatWhole(i18n.language, mealMacros(meal).kcal) });
    const isNow = firstPending?.mealId === meal.mealId;
    return {
      key: meal.mealId,
      state: status === 'eaten' ? 'done' : status === 'partial' ? 'part' : isNow ? 'now' : 'todo',
      title: mealTitle(t, meal),
      trailing: isNow
        ? { kind: 'tag', text: t('nutritionDay.tab.now') }
        : status === 'partial'
          ? { kind: 'text', text: t('nutritionDay.tab.half') }
          : status === 'missed'
            ? { kind: 'text', text: t('nutritionDay.tab.missed'), alert: true }
            : { kind: 'text', text: kcal },
      onPress: () => router.push({ pathname: '/nutrition/day/meal/[mealId]', params: { mealId: meal.mealId, date: selected } }),
    };
  });

  return (
    <>
      <SyncNoticeCard />

      <WeekStrip days={days} selected={selected} today={today} isDone={day.isDayDone} onSelect={setPicked} />

      <GestureDetector gesture={daySwipe.gesture}>
        <Reanimated.View style={[styles.day, daySwipe.style]}>
          <KcalLeftCard
            phase={phase}
            date={selected}
            meals={meals}
            eaten={day.eaten}
            mealsEaten={mealsEaten}
            logAvailable={logAvailable}
          />

          <NoteBox label={noteLabel} note={selectedDay?.day?.note} />

          {logFailed ? (
            <Card padded style={styles.logError}>
              <Text variant="mixSub" color="mu" style={styles.logErrorText}>
                {t('nutritionPlan.week.logError')}
              </Text>
              <Text
                variant="mixSubStrong"
                accessibilityRole="button"
                onPress={() => void (isToday ? todayLog.refetch() : weekLog.refetch())}
              >
                {t('nutritionPlan.retry')}
              </Text>
            </Card>
          ) : null}

          {rows.length > 0 ? <Timeline rows={rows} accessibilityLabel={t('nutritionPlan.week.meals')} /> : null}

          {isToday && logAvailable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('nutritionDay.tab.addFood')}
              onPress={() => router.push('/nutrition/day/add-food')}
              style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
            >
              <SymbolView name="plus" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.fieldIcon} />
              <Text variant="mixRowTitle" color="mu">
                {t('nutritionDay.tab.addFood')}
              </Text>
            </Pressable>
          ) : null}

          {offPlan.length > 0 ? (
            <Card padded>
              <OffPlanGroup
                entries={offPlan}
                removingId={removeOffPlan.isPending ? removeOffPlan.variables : undefined}
                onOpenFood={(foodId) => openFood(foodId)}
                onRemove={removeEntry}
              />
            </Card>
          ) : null}
        </Reanimated.View>
      </GestureDetector>
    </>
  );
}

/** Whether a failed week-plan call means "no plan yet" rather than a real error. */
export const isMissingPlan = (error: unknown): boolean => getErrorStatus(error) === 404;

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    // The day's cards, moved together by a day swipe.
    day: {
      gap: theme.spacing.xl,
    },
    logError: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    logErrorText: {
      flex: 1,
    },
    slot: {
      minHeight: theme.sizes.mixRow,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.cardInset,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.selectionRing,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
