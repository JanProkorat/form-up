import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { MacroBadges } from '@/components/nutrition/plan/MacroBadges';
import { ProgressFill } from '@/components/ProgressFill';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DayCardProps = {
  /** "Thursday · today". */
  title: string;
  eatenMeals: number;
  totalMeals: number;
  eaten: Macros;
  /** The day's planned kcal; the "/ target" part and the bar are left out without it. */
  targetKcal: number | undefined;
  /** The meal rows. */
  children: ReactNode;
};

/** One plan day (board 09-02): what was eaten against the plan, the macros and the meal rows. */
export function DayCard({ title, eatenMeals, totalMeals, eaten, targetKcal, children }: DayCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const ratio = targetKcal && targetKcal > 0 ? Math.min(Math.max(eaten.kcal / targetKcal, 0), 1) : 0;

  return (
    <Card padded style={styles.card}>
      <View style={styles.head}>
        <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {totalMeals > 0 ? (
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionLibrary.week.eatenOf', { done: eatenMeals, total: totalMeals })}
          </Text>
        ) : null}
      </View>

      <View style={styles.kcal}>
        <Text variant="mixNum">{formatWhole(language, eaten.kcal)}</Text>
        {targetKcal ? (
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionLibrary.week.ofKcal', { target: formatWhole(language, targetKcal) })}
          </Text>
        ) : (
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionPlan.summary.kcal')}
          </Text>
        )}
      </View>

      {targetKcal ? (
        <View style={styles.track}>
          <ProgressFill ratio={ratio} color={theme.colors.nutrition} style={styles.fill} />
        </View>
      ) : null}

      <MacroBadges macros={eaten} />

      <View style={styles.rows}>{children}</View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.lg,
      padding: theme.spacing.roomy,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    kcal: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.xs,
    },
    track: {
      height: theme.sizes.mixSegmentBar,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
      overflow: 'hidden',
    },
    fill: {
      height: theme.sizes.mixSegmentBar,
      borderRadius: theme.radii.pill,
    },
    rows: {
      marginTop: theme.spacing.xs,
    },
  });
