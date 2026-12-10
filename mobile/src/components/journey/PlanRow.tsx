import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { ClientOwnPlanItem, GetClientPlanSummaryResponse } from '@/api/generated';
import { isActivePlan, planKind } from '@/api/plans';
import { Text } from '@/components/Text';
import {
  EMPTY_VALUE,
  changeLabel,
  parseTime,
  percentLabel,
  planPeriodLabel,
  planWindow,
} from '@/components/journey/format';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type PlanRowProps = {
  plan: ClientOwnPlanItem;
  /** Current time in ms, used to end an active plan's period. */
  now: number;
  /** Summary of a finished plan; supplies the weight change shown on its row. */
  summary?: GetClientPlanSummaryResponse;
  /** Only finished plans open the Plan summary; an active plan row is shown but not pressable. */
  onPress?: () => void;
};

/** One plan in the Journey list (board `.tli`): round area icon, plan name, a status word and a chevron when it opens. */
export function PlanRow({ plan, now, summary, onPress }: PlanRowProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const theme = useTheme();
  const styles = makeStyles(theme);
  const kind = planKind(plan);
  const active = isActivePlan(plan);
  const fill = kind === 'training' ? theme.colors.training : theme.colors.nutrition;

  const window = planWindow(plan, now, active);
  const coachFirstName = plan.professionalName?.trim().split(/\s+/)[0];
  const meta = [
    coachFirstName,
    planPeriodLabel(t, language, parseTime(plan.startDate), window ? window.to : null, active),
  ]
    .filter(Boolean)
    .join(' · ');

  const progress: string[] = [];
  if (active && plan.currentWeek !== undefined && plan.totalWeeks) {
    progress.push(t('journey.plan.week', { current: plan.currentWeek, total: plan.totalWeeks }));
  }
  if (kind === 'training' && plan.sessionsTotal !== undefined && plan.sessionsDone !== undefined) {
    progress.push(t('journey.plan.sessions', { done: plan.sessionsDone, total: plan.sessionsTotal }));
  }
  if (kind === 'nutrition' && plan.mealsLoggedPercent !== undefined) {
    progress.push(t('journey.plan.mealsLogged', { value: percentLabel(t, language, plan.mealsLoggedPercent) }));
  }
  const weightChange = active
    ? EMPTY_VALUE
    : changeLabel(t, language, summary?.weightStartKg, summary?.weightEndKg, 'kg');
  if (weightChange !== EMPTY_VALUE) progress.push(weightChange);

  const statusLabel = active ? t('mixProfile.journey.now') : t('mixProfile.journey.summary');
  const detail = [meta, progress.join(' · ')].filter(Boolean).join(' · ');
  const content = (
    <>
      <View style={[styles.disc, { backgroundColor: fill }]}>
        <SymbolView
          name={kind === 'training' ? 'dumbbell.fill' : 'fork.knife'}
          tintColor={kind === 'training' ? theme.colors.onTraining : theme.colors.onNutrition}
          size={theme.sizes.mixIconTileGlyph + theme.spacing.xxs}
        />
      </View>
      <View style={styles.titles}>
        <Text variant="mixDlSmall" numberOfLines={2}>
          {plan.planName}
        </Text>
        {detail ? (
          <Text variant="mixSub" color="mu" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text variant="mixSectionLabel" color="mu" style={styles.status}>
        {statusLabel}
      </Text>
      {onPress ? (
        <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
      ) : null}
    </>
  );

  const label = [plan.planName, statusLabel, detail].filter(Boolean).join(', ');

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      minHeight: theme.sizes.mixRow,
      paddingVertical: theme.spacing.xs,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    disc: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titles: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    status: {
      textTransform: 'uppercase',
    },
  });
