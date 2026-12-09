import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FullPlanWeek, GetFullPlanResponse } from '@/api/generated';
import {
  eatenInWeek,
  eatenShareInWeek,
  formatShortDate,
  isoDay,
  localToday,
  weekMealCount,
  weekPhase,
} from '@/components/nutrition/plan/model';
import { TimelineRow } from '@/components/nutrition/plans/TimelineRow';
import type { TimelineKind } from '@/components/nutrition/plans/TimelineRow';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const percent = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

type Row = {
  key: string;
  kind: TimelineKind;
  title: string;
  detail?: string;
  nested?: boolean;
  expanded?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

type PlanTimelineProps = {
  plan: GetFullPlanResponse;
  onOpenWeek: (week: FullPlanWeek) => void;
};

/** The plan's weeks as one timeline card: past weeks folded into one row, this week, weeks ahead, weeks in preparation. */
export function PlanTimeline({ plan, onOpenWeek }: PlanTimelineProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const [pastOpen, setPastOpen] = useState(false);

  const today = localToday();
  const weeks = plan.weeks ?? [];
  const eatenIds = new Set(plan.eatenMealIds ?? []);
  const totalWeeks = plan.totalWeeks ?? weeks.length;
  const pastWeeks = weeks.filter((week) => weekPhase(week, today) === 'past');
  const current = weeks.find((week) => weekPhase(week, today) === 'current');
  const futureWeeks = weeks.filter((week) => weekPhase(week, today) === 'future');
  const published = new Set(weeks.map((week) => week.weekNumber));
  const preparing = Array.from({ length: totalWeeks }, (_, index) => index + 1).filter((number) => !published.has(number));

  const weekTitle = (week: number | undefined) => t('nutritionPlan.plan.week', { week });
  const share = (week: FullPlanWeek) =>
    t('nutritionPlan.plan.percent', {
      value: percent(eatenShareInWeek(week, eatenIds, plan.eatenItemIdsByMeal), weekMealCount(week)),
    });

  const pastRow = (week: FullPlanWeek, nested: boolean): Row => ({
    key: `past-${week.weekNumber}`,
    kind: 'past',
    title: weekTitle(week.weekNumber),
    detail: share(week),
    nested,
    onPress: () => onOpenWeek(week),
  });

  const rows: Row[] = [];
  const first = pastWeeks[0];
  const last = pastWeeks[pastWeeks.length - 1];
  if (first && last && pastWeeks.length >= 2) {
    const planned = pastWeeks.reduce((sum, week) => sum + weekMealCount(week), 0);
    const eaten = pastWeeks.reduce(
      (sum, week) => sum + eatenShareInWeek(week, eatenIds, plan.eatenItemIdsByMeal),
      0,
    );
    rows.push({
      key: 'past-group',
      kind: 'group',
      title: t('nutritionPlan.plan.weeksRange', { from: first.weekNumber, to: last.weekNumber }),
      detail: t('nutritionPlan.plan.percent', { value: percent(eaten, planned) }),
      expanded: pastOpen,
      onPress: () => setPastOpen((open) => !open),
      accessibilityLabel: t('nutritionPlan.plan.togglePast'),
    });
    if (pastOpen) pastWeeks.forEach((week) => rows.push(pastRow(week, true)));
  } else {
    pastWeeks.forEach((week) => rows.push(pastRow(week, false)));
  }
  if (current) {
    rows.push({
      key: 'current',
      kind: 'current',
      title: weekTitle(current.weekNumber),
      detail: t('nutritionPlan.plan.ofMeals', { done: eatenInWeek(current, eatenIds), total: weekMealCount(current) }),
      onPress: () => onOpenWeek(current),
    });
  }
  for (const week of futureWeeks) {
    rows.push({
      key: `future-${week.weekNumber}`,
      kind: 'future',
      title: weekTitle(week.weekNumber),
      detail: formatShortDate(language, isoDay(week.weekStartDate)),
      onPress: () => onOpenWeek(week),
    });
  }
  for (const number of preparing) {
    rows.push({
      key: `preparing-${number}`,
      kind: 'preparing',
      title: weekTitle(number),
      detail: t('nutritionLibrary.plans.preparing'),
    });
  }

  return (
    <Card padded style={styles.card}>
      {rows.map((row, index) => (
        <TimelineRow
          key={row.key}
          kind={row.kind}
          title={row.title}
          detail={row.detail}
          nested={row.nested}
          expanded={row.expanded}
          connector={index < rows.length - 1}
          onPress={row.onPress}
          accessibilityLabel={row.accessibilityLabel}
        />
      ))}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.roomy,
      paddingHorizontal: theme.spacing.roomy,
    },
  });
