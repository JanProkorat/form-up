import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { formatWhole } from '@/components/nutrition/meal/format';
import { weekdayInitial, weekdayName } from '@/components/nutrition/plan/model';
import type { WeekDay } from '@/components/nutrition/plan/model';
import { barScale, weekBars } from '@/components/nutrition/week/model';
import { Text } from '@/components/Text';
import { Card, StepDot } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import type { Theme } from '@/theme';

/** Share of the nutrition green used for a bar of a day that is not fully eaten. */
const PALE_BAR_ALPHA = 0.4;

export type DayProgress = { eaten: number; total: number };

type WeekCardProps = {
  days: WeekDay[];
  selected: string;
  today: string;
  progress: Readonly<Record<string, DayProgress>>;
  /** The plan's daily kcal target, shown while the week is still running. */
  target: number | undefined;
  /** Set once the week is over: the date range and the share of its meals that were eaten. */
  finished?: { range: string; percent: number };
  onSelect: (date: string) => void;
};

/** Week card (board 09-02): the planned kcal of each day as a bar and a day chip under it. */
export function WeekCard({ days, selected, today, progress, target, finished, onSelect }: WeekCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;

  const bars = weekBars(days);
  const scale = barScale(bars, target && target > 0 ? target : undefined);
  const pale = withAlpha(theme.colors.nutrition, PALE_BAR_ALPHA);

  return (
    <Card padded style={styles.card}>
      <View style={styles.head}>
        {finished ? (
          <>
            <StepDot state="done" />
            <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.headLabel}>
              {t('nutritionLibrary.week.finishedRange', { range: finished.range })}
            </Text>
            <View style={styles.headValue}>
              <Text variant="mixNumSmall">{String(finished.percent)}</Text>
              <Text variant="mixSectionLabel" color="mu">
                {t('nutritionLibrary.week.percentEaten')}
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.bowl}>
              <SymbolView name="fork.knife" weight="medium" tintColor={theme.colors.onNutrition} size={theme.sizes.mixIconTileGlyph} />
            </View>
            <Text variant="mixSectionLabel" color="mu" style={styles.headLabel}>
              {t('nutritionLibrary.week.kcalADay')}
            </Text>
            {target ? (
              <View style={styles.headValue}>
                <Text variant="mixNumSmall">{formatWhole(language, target)}</Text>
                <Text variant="mixSectionLabel" color="mu">
                  {t('nutritionLibrary.week.target')}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.chart}>
        {bars.map(({ date, kcal }) => {
          const stats = progress[date];
          const full = stats !== undefined && stats.total > 0 && stats.eaten >= stats.total;
          return (
            <View key={date} style={styles.column}>
              <View
                style={[
                  styles.bar,
                  { height: `${(kcal / scale) * 100}%`, backgroundColor: full ? theme.colors.nutrition : pale },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.baseline} />

      <View style={styles.chips}>
        {days.map(({ date }) => {
          const stats = progress[date];
          const full = stats !== undefined && stats.total > 0 && stats.eaten >= stats.total;
          const isSelected = date === selected;
          const name = weekdayName(language, date);
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={date === today ? t('nutritionPlan.week.todayLabel', { day: name }) : name}
              onPress={() => onSelect(date)}
              style={[styles.chip, full && styles.chipFull, isSelected && styles.chipSelected, isSelected && !full && styles.chipRing]}
            >
              <Text variant="mixStep" color={full ? 'onNutrition' : isSelected ? 'ink' : 'mu'}>
                {weekdayInitial(language, date).toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.md,
      padding: theme.spacing.roomy,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    bowl: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.nutrition,
    },
    headLabel: {
      flex: 1,
      minWidth: 0,
    },
    headValue: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.xs,
    },
    chart: {
      height: theme.sizes.weekBars + theme.spacing.xs,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.xs,
    },
    column: {
      flex: 1,
      height: '100%',
      justifyContent: 'flex-end',
    },
    bar: {
      minHeight: theme.sizes.weekBarMin,
      borderTopLeftRadius: theme.sizes.weekBarRadius,
      borderTopRightRadius: theme.sizes.weekBarRadius,
      borderBottomLeftRadius: theme.radii.xs,
      borderBottomRightRadius: theme.radii.xs,
    },
    baseline: {
      borderTopWidth: theme.sizes.border,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    chips: {
      flexDirection: 'row',
      gap: theme.spacing.xs,
    },
    chip: {
      flex: 1,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.mixTag,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
      borderWidth: theme.sizes.selectionRing,
      borderColor: 'transparent',
    },
    chipFull: {
      backgroundColor: theme.colors.nutrition,
    },
    chipSelected: {
      borderColor: theme.colors.nutrition,
    },
    chipRing: {
      backgroundColor: theme.colors.sf,
    },
  });
