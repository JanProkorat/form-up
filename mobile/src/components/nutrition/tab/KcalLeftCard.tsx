import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { NutritionMeal } from '@/api/nutrition';
import { EMPTY_MACROS, addMacros, formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { mealMacros } from '@/components/nutrition/meals/model';
import { weekdayName } from '@/components/nutrition/plan/model';
import type { DayPhase } from '@/components/nutrition/tab/model';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

const MACROS: { key: 'protein' | 'carbs' | 'fat' | 'fiber'; dot: keyof Colors }[] = [
  { key: 'protein', dot: 'macroProtein' },
  { key: 'carbs', dot: 'macroCarbs' },
  { key: 'fat', dot: 'macroFat' },
  { key: 'fiber', dot: 'macroFiber' },
];

const remaining = (planned: Macros, eaten: Macros): Macros => ({
  kcal: Math.max(planned.kcal - eaten.kcal, 0),
  protein: Math.max(planned.protein - eaten.protein, 0),
  carbs: Math.max(planned.carbs - eaten.carbs, 0),
  fat: Math.max(planned.fat - eaten.fat, 0),
  fiber: Math.max(planned.fiber - eaten.fiber, 0),
});

type KcalLeftCardProps = {
  phase: DayPhase;
  /** ISO date of the picked day. */
  date: string;
  meals: NutritionMeal[];
  /** Eaten macros of the day, off-plan food included. */
  eaten: Macros;
  /** Meals of the day that are eaten; unused for a future day. */
  mealsEaten: number;
  /** The log has not loaded: the figures would read as nothing eaten, so only the plan is shown. */
  logAvailable: boolean;
};

/**
 * The day's headline card. Today it counts down: what the day's meals plan minus what is eaten, never below zero.
 * A past day shows what was eaten, a future day what is planned. Full macro words belong to this tab alone.
 */
export function KcalLeftCard({ phase, date, meals, eaten, mealsEaten, logAvailable }: KcalLeftCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const planned = meals.map(mealMacros).reduce(addMacros, EMPTY_MACROS);
  const showEaten = phase === 'past' && logAvailable;
  const shown = phase === 'today' && logAvailable ? remaining(planned, eaten) : showEaten ? eaten : planned;
  const unit = phase === 'today' && logAvailable ? t('nutritionDay.tab.kcalLeft') : showEaten ? t('nutritionDay.tab.kcalEaten') : t('nutritionDay.tab.kcalPlanned');
  const day = weekdayName(language, date);
  const head =
    phase === 'today'
      ? t('nutritionDay.tab.headToday', { done: mealsEaten, total: meals.length })
      : phase === 'past'
        ? t('nutritionDay.tab.headDay', { day, done: mealsEaten, total: meals.length })
        : t('nutritionDay.tab.headFuture', { day, count: meals.length });

  return (
    <Card padded style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <SymbolView name="fork.knife" weight="medium" tintColor={theme.colors.onNutrition} size={theme.sizes.mixIconTileGlyph + theme.spacing.xxs} />
        </View>
        <Text variant="mixSectionLabel" color="mu" accessibilityRole="header" style={styles.headText}>
          {head}
        </Text>
      </View>

      {meals.length === 0 ? (
        <Text variant="mixBody" color="mu">
          {t('nutritionPlan.week.noMeals')}
        </Text>
      ) : (
        <>
          <View
            accessible
            accessibilityLabel={`${formatWhole(language, shown.kcal)} ${unit}`}
            style={styles.kcal}
          >
            <Text variant="mixNum">{formatWhole(language, shown.kcal)}</Text>
            <Text variant="mixSectionLabel" color="mu">
              {unit}
            </Text>
          </View>
          <View style={styles.macros}>
            {MACROS.map(({ key, dot }) => {
              const value = t('nutritionMeal.macros.grams', { value: formatWhole(language, shown[key]) });
              return (
                <View key={key} accessible accessibilityLabel={`${t(`nutritionMeal.macros.${key}`)}, ${value}`} style={styles.macro}>
                  <Text variant="mixNumSmall">{value}</Text>
                  <View style={styles.caption}>
                    <View style={[styles.dot, { backgroundColor: theme.colors[dot] }]} />
                    <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
                      {t(`nutritionMeal.macros.${key}`)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.cardInset,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    icon: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.nutrition,
    },
    headText: {
      flex: 1,
      minWidth: 0,
    },
    kcal: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    macros: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: theme.spacing.xs,
    },
    macro: {
      flexShrink: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    caption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.snug,
    },
    dot: {
      width: theme.sizes.mixTagDot,
      height: theme.sizes.mixTagDot,
      borderRadius: theme.radii.pill,
    },
  });
