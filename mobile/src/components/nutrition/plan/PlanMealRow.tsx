import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { StepDot } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type PlanMealStatus = 'eaten' | 'partial' | 'pending' | 'missed';

type PlanMealRowProps = {
  title: string;
  kcal: number;
  status: PlanMealStatus;
  /** Days that have not come yet show no eaten state. */
  hideStatus?: boolean;
  /** Opens the meal's recipe or food; a meal with neither has no chevron. */
  onPress?: () => void;
  divider?: boolean;
};

/** Read-only meal row of a plan week (board `.tli`): status dot, meal name, kcal or "Skipped", chevron. */
export function PlanMealRow({ title, kcal, status, hideStatus = false, onPress, divider = false }: PlanMealRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const eaten = status === 'eaten' && !hideStatus;
  const shown = hideStatus ? 'pending' : status;
  const detail =
    shown === 'missed'
      ? t('nutritionLibrary.week.skipped')
      : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(Math.round(kcal));

  const content = (
    <>
      <StepDot state={shown === 'eaten' ? 'done' : shown === 'partial' ? 'part' : 'todo'} />
      <Text variant="mixRowTitle" color={eaten ? 'mu' : 'ink'} numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Text variant="mixSectionLabel" color="mu">
        {detail}
      </Text>
      <View style={styles.chevron}>
        {onPress ? (
          <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
        ) : null}
      </View>
    </>
  );

  const label = `${title}, ${detail}`;
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={[styles.row, divider && styles.divider]}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: theme.sizes.mixRow + theme.spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    chevron: {
      width: theme.sizes.mixChevron,
    },
  });
