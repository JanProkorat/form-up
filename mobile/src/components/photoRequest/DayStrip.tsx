import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { formatRequestDay } from '@/components/photoRequest/format';
import type { DayCell } from '@/components/photoRequest/model';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const DAYS_PER_ROW = 7;

type DayStripProps = {
  cells: readonly DayCell[];
  /** The day being shown; it gets the ring. */
  selected: number;
  /** Called with the tapped day. Days still to come are not tappable. */
  onSelect: (day: number) => void;
};

/** One dot per day of an every-day request: sent, missed, today or still to come. Tapping a day opens it. */
export function DayStrip({ cells, selected, onSelect }: DayStripProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.strip}>
      {cells.map((cell) => {
        const date = formatRequestDay(i18n.language, cell.date);
        const label =
          cell.state === 'sent' || cell.state === 'missed'
            ? t(`photoRequest.daily.day.${cell.state}`, { date })
            : cell.isToday
              ? t('photoRequest.daily.dayToday', { date })
              : date;
        const isSelected = cell.day === selected;
        const open = cell.state !== 'upcoming';
        const sent = cell.state === 'sent';
        const ring = isSelected || (cell.isToday && !sent);
        return (
          <View key={cell.day} style={styles.cell}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected, disabled: !open }}
              disabled={!open}
              hitSlop={theme.spacing.xxs}
              onPress={() => onSelect(cell.day)}
              style={[
                styles.dot,
                sent ? styles.dotSent : null,
                cell.state === 'missed' ? styles.dotMissed : null,
                cell.state === 'upcoming' || cell.state === 'unknown' ? styles.dotQuiet : null,
                ring ? (sent ? styles.ringOnSent : styles.ring) : null,
              ]}
            >
              <Text
                variant="mixStep"
                color={sent ? 'onAccent' : cell.state === 'upcoming' || cell.state === 'unknown' ? 'mu' : 'ink'}
              >
                {cell.state === 'missed' ? '–' : String(cell.date.getDate())}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    strip: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: theme.spacing.xs,
    },
    cell: {
      width: `${100 / DAYS_PER_ROW}%`,
      alignItems: 'center',
    },
    dot: {
      width: '92%',
      height: theme.sizes.mixButtonFull - theme.spacing.xs,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.selectionRing,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.sf,
    },
    // Red marks a sent day (done), never an action.
    dotSent: {
      backgroundColor: theme.colors.done,
    },
    dotMissed: {
      borderStyle: 'dashed',
      borderColor: theme.colors.mu,
      backgroundColor: 'transparent',
    },
    dotQuiet: {
      backgroundColor: theme.colors.soft,
    },
    ring: {
      borderStyle: 'solid',
      borderColor: theme.colors.done,
      backgroundColor: theme.colors.sf,
    },
    ringOnSent: {
      borderColor: theme.colors.ink,
    },
  });
