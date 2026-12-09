import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

type PlanHeroProps = {
  planName: string;
  /** Nutritionist who wrote the plan; the first word is shown beside the avatar. */
  coachName?: string;
  dailyKcal?: number;
  /** The running week, or undefined before the plan starts. */
  currentWeek?: number;
  totalWeeks: number;
};

/** Plan card at the top of Plans (board `.dr.hero`): coach and daily energy, the plan name, and the week count. */
export function PlanHero({ planName, coachName, dailyKcal, currentWeek, totalWeeks }: PlanHeroProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const firstName = coachName?.split(/\s+/)[0] ?? '';
  const kcal = dailyKcal ? formatWhole(i18n.language, dailyKcal) : '';
  const line = [firstName, kcal ? t('nutritionLibrary.plans.kcalADay', { value: kcal }) : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <Card padded style={styles.card}>
      {coachName || line ? (
        <View style={styles.coach}>
          {coachName ? (
            <View style={styles.avatar}>
              <Text variant="captionStrong" color="onNutrition">
                {initials(coachName)}
              </Text>
            </View>
          ) : null}
          {line ? (
            <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.coachLine}>
              {line}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.main}>
        <Text variant="mixDl" numberOfLines={2} style={styles.name}>
          {planName}
        </Text>
        <View style={styles.weeks} accessible accessibilityLabel={currentWeek ? t('nutritionPlan.plan.weekOf', { week: currentWeek, total: totalWeeks }) : t('nutritionPlan.plan.weeksTotal', { total: totalWeeks })}>
          <Text variant="mixNum">{String(currentWeek ?? totalWeeks)}</Text>
          <Text variant="mixSectionLabel" color="mu" style={styles.weeksLabel}>
            {currentWeek
              ? t('nutritionLibrary.plans.weeksOf', { total: totalWeeks })
              : t('nutritionLibrary.plans.weeks')}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.xl,
      padding: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
    },
    coach: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    avatar: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.nutrition,
    },
    coachLine: {
      flex: 1,
    },
    main: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
    weeks: {
      alignItems: 'flex-end',
      gap: theme.spacing.hair,
    },
    weeksLabel: {
      textAlign: 'right',
    },
  });
