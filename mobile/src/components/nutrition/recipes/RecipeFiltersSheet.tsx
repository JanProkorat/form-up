import { ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Allergen, DietaryPreference } from '@/api/generated';
import { MEAL_CHIPS, TIME_LIMITS } from '@/components/nutrition/recipes/model';
import type { MealChip, RecipeFilters } from '@/components/nutrition/recipes/model';
import { Text } from '@/components/Text';
import { AllergenTag, Button, Chip, DietTag, SectionLabel, Sheet } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Share of the window height the scrolling part of the sheet may take, so the buttons stay in view. */
const BODY_SHARE = 0.6;

const DIETS = Object.values(DietaryPreference);
const ALLERGENS = Object.values(Allergen);

const toggle = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

type RecipeFiltersSheetProps = {
  visible: boolean;
  onClose: () => void;
  filters: RecipeFilters;
  onChange: (next: RecipeFilters) => void;
  /** Recipes of the current plan only (on) or of all the client's plans (off). */
  onlyInPlan: boolean;
  /** Without a current plan the switch is off and cannot be turned on. */
  canLimitToPlan: boolean;
  onToggleOnlyInPlan: (value: boolean) => void;
  /** Allergens from the client's profile, named in the note next to "Leave out". */
  profileAllergens: readonly Allergen[];
  resultCount: number;
  onClear: () => void;
};

/** Filters bottom sheet (board 11-03): scope, meal, diet, allergens to leave out and time. */
export function RecipeFiltersSheet({
  visible,
  onClose,
  filters,
  onChange,
  onlyInPlan,
  canLimitToPlan,
  onToggleOnlyInPlan,
  profileAllergens,
  resultCount,
  onClear,
}: RecipeFiltersSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { height } = useWindowDimensions();
  const fromProfile = profileAllergens.filter((allergen) => filters.allergens.includes(allergen));

  return (
    <Sheet visible={visible} title={t('nutritionLibrary.filters.title')} onClose={onClose}>
      <ScrollView style={{ maxHeight: height * BODY_SHARE }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.scope}>
          <View style={styles.scopeCopy}>
            <Text variant="mixRowTitle">{t('nutritionLibrary.filters.onlyInPlan')}</Text>
            <Text variant="mixSub" color="mu">
              {t('nutritionLibrary.filters.onlyInPlanHint')}
            </Text>
          </View>
          <Switch
            accessibilityLabel={t('nutritionLibrary.filters.onlyInPlan')}
            value={onlyInPlan}
            disabled={!canLimitToPlan}
            onValueChange={onToggleOnlyInPlan}
            trackColor={{ true: theme.colors.act, false: theme.colors.soft }}
            thumbColor={onlyInPlan ? theme.colors.onAct : theme.colors.mu}
          />
        </View>

        <View style={styles.group}>
          <SectionLabel>{t('nutritionLibrary.filters.meal')}</SectionLabel>
          <View style={styles.wrap}>
            {MEAL_CHIPS.map((chip: MealChip) => (
              <Chip
                key={chip}
                label={t(`nutritionRecipes.chips.${chip}`)}
                selected={filters.meals.includes(chip)}
                onPress={() => onChange({ ...filters, meals: toggle(filters.meals, chip) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <SectionLabel>{t('nutritionLibrary.filters.diet')}</SectionLabel>
          <View style={styles.wrap}>
            {DIETS.map((diet) => (
              <DietTag
                key={diet}
                value={diet}
                selected={filters.diets.includes(diet)}
                onPress={() => onChange({ ...filters, diets: toggle(filters.diets, diet) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <View style={styles.labelRow}>
            <SectionLabel>{t('nutritionLibrary.filters.leaveOut')}</SectionLabel>
            {fromProfile.length > 0 ? (
              <Text variant="mixSub" color="mu" numberOfLines={1} style={styles.profileNote}>
                {t('nutritionLibrary.filters.fromProfile', {
                  names: fromProfile.map((allergen) => t(`nutritionFood.allergenNames.${allergen}`)).join(', '),
                })}
              </Text>
            ) : null}
          </View>
          <View style={styles.wrap}>
            {ALLERGENS.map((allergen) => (
              <AllergenTag
                key={allergen}
                value={allergen}
                selected={filters.allergens.includes(allergen)}
                onPress={() => onChange({ ...filters, allergens: toggle(filters.allergens, allergen) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <SectionLabel>{t('nutritionLibrary.filters.time')}</SectionLabel>
          <View style={styles.wrap}>
            {TIME_LIMITS.map((limit) => (
              <Chip
                key={limit}
                label={limit === 0 ? t('nutritionLibrary.filters.anyTime') : t('nutritionRecipes.minutes', { value: limit })}
                selected={(filters.maxMinutes ?? 0) === limit}
                onPress={() => onChange({ ...filters, maxMinutes: limit === 0 ? undefined : limit })}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button label={t('nutritionLibrary.filters.clear')} variant="soft" size="full" onPress={onClear} style={styles.clear} />
        <Button
          label={t('nutritionLibrary.filters.show', { count: resultCount })}
          size="full"
          onPress={onClose}
          style={styles.show}
        />
      </View>
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    body: {
      gap: theme.spacing.lg,
      paddingBottom: theme.spacing.xs,
    },
    scope: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    scopeCopy: {
      flex: 1,
      gap: theme.spacing.hair,
    },
    group: {
      gap: theme.spacing.xs,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    profileNote: {
      flexShrink: 1,
    },
    wrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
    footer: {
      flexDirection: 'row',
      gap: theme.spacing.md,
      paddingTop: theme.spacing.xs,
    },
    clear: {
      flex: 1,
    },
    show: {
      flex: 2,
    },
  });
