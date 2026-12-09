import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { weekdayInitial, weekdayName } from '@/components/nutrition/plan/model';
import type { WeekDay } from '@/components/nutrition/plan/model';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type WeekStripProps = {
  days: WeekDay[];
  /** The picked day's ISO date. */
  selected: string;
  today: string;
  /** Days whose meals are all eaten fill red. */
  isDone: (day: WeekDay) => boolean;
  onSelect: (date: string) => void;
};

/** The current plan week as seven chips: done days red, today ringed in red, the picked day ringed in ink. */
export function WeekStrip({ days, selected, today, isDone, onSelect }: WeekStripProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {days.map((entry) => {
        const done = isDone(entry);
        const isToday = entry.date === today;
        const picked = entry.date === selected;
        const name = weekdayName(i18n.language, entry.date);
        const label = done ? t('nutritionDay.strip.done', { day: name }) : isToday ? t('nutritionDay.strip.today', { day: name }) : name;
        return (
          <Pressable
            key={entry.date}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: picked }}
            onPress={() => onSelect(entry.date)}
            style={({ pressed }) => [
              styles.chip,
              done && styles.done,
              isToday && !done && styles.today,
              picked && !isToday && styles.picked,
              pressed && styles.pressed,
            ]}
          >
            <Text variant="mixStep" color={done ? 'onAccent' : isToday || picked ? 'ink' : 'mu'}>
              {weekdayInitial(i18n.language, entry.date)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: theme.spacing.snug,
    },
    chip: {
      flex: 1,
      minWidth: 0,
      height: theme.sizes.segment,
      borderRadius: theme.radii.field,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
      borderWidth: theme.sizes.selectionRing,
      borderColor: 'transparent',
    },
    done: {
      backgroundColor: theme.colors.done,
    },
    today: {
      backgroundColor: 'transparent',
      borderColor: theme.colors.done,
    },
    picked: {
      borderColor: theme.colors.act,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
