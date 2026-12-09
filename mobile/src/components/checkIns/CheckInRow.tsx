import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { CheckInHistoryItem } from '@/api/checkIns';
import { coachFullName } from '@/api/professionals';
import { CoachAvatar } from '@/components/coach/CoachAvatar';
import { StatusPill } from '@/components/checkIns/StatusPill';
import { parseCalendarDate, splitName, weekLabel } from '@/components/checkIns/model';
import type { CheckInStatus } from '@/components/checkIns/model';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CheckInRowProps = {
  item: CheckInHistoryItem;
  status: CheckInStatus | undefined;
  /** Opens the submitted answers; omitted for a missed check-in, which has none. */
  onPress?: () => void;
};

/** One past check-in: coach avatar, the week it covered, the coach's name and the outcome. */
export function CheckInRow({ item, status, onPress }: CheckInRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  const week = parseCalendarDate(item.weekStartDate);
  const name = splitName(item.professionalName);
  const title = week ? t('checkInHistory.weekOf', { date: weekLabel(i18n.language, week) }) : '';
  const coach = coachFullName(name);
  const outcome = status ? t(`checkInHistory.status.${status}`) : null;

  const content = (
    <>
      <CoachAvatar coach={name} size={theme.sizes.chatAvatar} initialsVariant="chipSmall" />
      <View style={styles.copy}>
        <Text variant="mixRowTitle" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="mixSub" color="mu" numberOfLines={1}>
          {coach}
        </Text>
      </View>
      {status ? <StatusPill status={status} /> : null}
      {onPress ? (
        <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
      ) : null}
    </>
  );
  const label = [title, coach, outcome].filter(Boolean).join(', ');

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={[styles.row, status === 'missed' && styles.missed]}>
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
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.md,
    },
    missed: {
      opacity: theme.opacity.missed,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.xxs / 2,
    },
  });
