import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import { mealMacros } from '@/components/nutrition/meals/model';
import { Text } from '@/components/Text';
import { StepDot } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { Display } from './Display';
import { MixAvatar } from './MixAvatar';
import type { MealState } from './runningModel';

type NutritionCardProps = {
  /** Hero card when nutrition leads Today, compact when it sits under the training sessions. */
  variant: 'hero' | 'compact';
  meals: readonly MealState[];
  /** Kcal still to eat today; hidden when the plan has no target. */
  kcalLeft: number | undefined;
  /** Plan notice (last week, plan ends) that replaces the label line. */
  notice?: string | undefined;
  onPress: () => void;
};

/** The meal's own name, or the label of its kind. */
const mealLabel = (t: TFunction, meal: MealState['meal']): string =>
  meal.name?.trim() || (meal.kind ? t(`nutritionMeal.kind.${meal.kind}`) : t('nutritionMeal.title'));

/** Today's meals: the next one, kcal left and a dot per meal (boards `Main`, `TodayNutritionOnly`). */
export function NutritionCard({ variant, meals, kcalLeft, notice, onPress }: NutritionCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const hero = variant === 'hero';

  const next = meals.find((entry) => entry.state !== 'done')?.meal;
  const nextName = next ? mealLabel(t, next) : undefined;
  const label =
    notice ??
    (next && nextName
      ? hero
        ? t('todayMix.running.nextMeal', { kcal: formatWhole(i18n.language, mealMacros(next).kcal) })
        : t('todayMix.running.next', { meal: nextName })
      : t('todayMix.running.nutritionToday'));
  const title = nextName ?? t('todayMix.running.mealsDone');
  // One long word ("Frühstück") would break mid-word beside the kcal figure: shrink it on one line instead.
  const singleWord = !/\s/.test(title.trim());
  const left = kcalLeft === undefined ? undefined : formatWhole(i18n.language, Math.max(kcalLeft, 0));
  const unit = t('todayMix.running.kcalLeft');

  const figure =
    left === undefined ? null : (
      <View style={styles.figure} accessible accessibilityLabel={`${left} ${unit}`}>
        <Display size={hero ? 'nutritionHeroNumber' : 'nutritionNumber'}>{left}</Display>
        <Text variant="mixSectionLabel" color="mu" style={styles.unit}>
          {unit}
        </Text>
      </View>
    );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${title}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <View style={styles.head}>
          <MixAvatar role="Nutritionist" size={theme.sizes.mixButton} />
          {/* A plan notice is longer than the meal label and sits beside the kcal figure: give it a third line. */}
          <Text variant="mixSectionLabel" color="mu" numberOfLines={notice ? 3 : 2} style={styles.label}>
            {label}
          </Text>
        </View>
        {hero ? null : figure}
      </View>
      {hero ? (
        <View style={styles.titleRow}>
          <Display
            title
            size="doneTitle"
            numberOfLines={singleWord ? 1 : 2}
            adjustsFontSizeToFit={singleWord}
            minimumFontScale={singleWord ? 0.6 : undefined}
            style={styles.title}
          >
            {title}
          </Display>
          {figure}
        </View>
      ) : null}
      <View style={styles.dots} accessibilityLabel={t('todayMix.running.mealsLabel')}>
        {meals.map(({ meal, state }) => (
          <View key={meal.mealId} style={styles.dotItem}>
            <StepDot state={state} size={theme.sizes.mealDot} />
            <Text variant="mixMealLabel" color="mu" numberOfLines={1}>
              {mealLabel(t, meal)}
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.lg,
      padding: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    head: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    label: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.xxs,
    },
    unit: {
      maxWidth: theme.sizes.mixRow,
    },
    dots: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: theme.spacing.xs,
      paddingTop: theme.spacing.lg,
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    dotItem: {
      flex: 1,
      minWidth: 0,
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
  });
