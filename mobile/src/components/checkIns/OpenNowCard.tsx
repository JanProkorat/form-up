import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { CheckInHistoryItem } from '@/api/checkIns';
import { dueWeekday, parseCalendarDate, splitName, weekLabel } from '@/components/checkIns/model';
import { Text } from '@/components/Text';
import { useOpenCheckIn } from '@/hooks/usePendingQuestionnaires';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** A check-in still waiting for the client: the week, the coach and the day it is due; a tap opens the form. */
export function OpenNowCard({ item }: { item: CheckInHistoryItem }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const openCheckIn = useOpenCheckIn();

  const week = parseCalendarDate(item.weekStartDate);
  const title = week ? t('checkInHistory.weekOf', { date: weekLabel(i18n.language, week) }) : '';
  const coach = splitName(item.professionalName).firstName;
  const weekday = dueWeekday(i18n.language, item.dueAt);
  const caption = weekday ? t('checkInHistory.answerBy', { coach, weekday }) : coach;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[t('checkInHistory.openNow'), title, caption].join(', ')}
      accessibilityHint={t('today.questionnaire.fill')}
      onPress={() => void openCheckIn(item.id)}
      style={styles.card}
    >
      <Text variant="mixSectionLabel" color="mu" style={styles.upper}>
        {t('checkInHistory.openNow')}
      </Text>
      <Text variant="mixDlSmall">{title}</Text>
      <Text variant="mixSub" color="mu">
        {caption}
      </Text>
      <Text variant="mixButtonSmall" style={styles.action}>
        {t('today.questionnaire.fill')}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.hair,
      paddingVertical: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    upper: {
      textTransform: 'uppercase',
    },
    action: {
      marginTop: theme.spacing.xs,
    },
  });
