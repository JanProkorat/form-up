import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ClientPlanSummaryWeek } from '@/api/generated';
import { Text } from '@/components/Text';
import { useTheme, withAlpha } from '@/theme';
import type { Theme } from '@/theme';

const FULL_PERCENT = 100;
/** Share of the green kept for a week where only some meals were eaten. */
const PARTIAL_ALPHA = 0.4;

type WeekBarsProps = {
  /** One entry per plan week, oldest first. */
  weeks: readonly ClientPlanSummaryWeek[];
};

/** Week-by-week meals-eaten bars (board `.wbars`): full green when every planned meal was eaten, lighter green otherwise, a stub for a week without planned meals. */
export function WeekBars({ weeks }: WeekBarsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  if (!first || !last) return null;
  const middle = weeks[Math.floor((weeks.length - 1) / 2)];

  const percentOf = (week: ClientPlanSummaryWeek) =>
    typeof week.eatenPercent === 'number' ? Math.min(100, Math.max(0, week.eatenPercent)) : null;
  const label = (week: ClientPlanSummaryWeek) => t('mixProfile.summary.weekShort', { number: week.weekIndex });
  const description = weeks
    .map((week) => {
      const percent = percentOf(week);
      return `${label(week)}: ${percent === null ? t('mixProfile.summary.noMeals') : `${Math.round(percent)} %`}`;
    })
    .join(', ');

  return (
    <View accessible accessibilityLabel={`${t('mixProfile.summary.weekByWeek')}. ${description}`}>
      <View style={styles.bars} importantForAccessibility="no-hide-descendants">
        {weeks.map((week) => {
          const percent = percentOf(week);
          return (
            <View key={week.weekIndex} style={styles.slot}>
              <View
                style={[
                  styles.bar,
                  percent === null
                    ? styles.empty
                    : {
                        height: `${Math.max(percent, 0)}%`,
                        backgroundColor:
                          percent >= FULL_PERCENT
                            ? theme.colors.nutrition
                            : withAlpha(theme.colors.nutrition, PARTIAL_ALPHA),
                      },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.axis} importantForAccessibility="no-hide-descendants">
        <Text variant="mixSub" color="mu">
          {label(first)}
        </Text>
        {weeks.length > 2 && middle ? (
          <Text variant="mixSub" color="mu">
            {label(middle)}
          </Text>
        ) : null}
        {weeks.length > 1 ? (
          <Text variant="mixSub" color="mu">
            {label(last)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    bars: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.snug,
      height: theme.sizes.weekBars,
      borderBottomWidth: theme.sizes.border,
      borderBottomColor: theme.colors.line,
      borderStyle: 'dashed',
    },
    slot: {
      flex: 1,
      height: '100%',
      justifyContent: 'flex-end',
    },
    bar: {
      width: '100%',
      minHeight: theme.sizes.weekBarMin,
      borderRadius: theme.sizes.weekBarRadius,
    },
    empty: {
      height: theme.sizes.weekBarMin,
      backgroundColor: theme.colors.soft,
    },
    axis: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingTop: theme.spacing.xs,
    },
  });
