import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { trainingScale, useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { StripCell } from './model';

type WeekStripProps = {
  cells: StripCell[];
  /** Spoken summary of the strip. */
  label: string;
};

/** Seven day cells, Monday first: done in red, today ringed (board `.wstrip`). */
export function WeekStrip({ cells, label }: WeekStripProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.row}>
      {cells.map((cell, index) => (
        <View key={index} style={[styles.cell, cell === 'done' && styles.done, cell === 'now' && styles.now]}>
          <Text variant="mixStep" color={cell === 'done' ? 'onAccent' : cell === 'now' ? 'ink' : 'mu'}>
            {t(`training.weekdays.letter.${index + 1}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: theme.spacing.snug,
    },
    cell: {
      flex: 1,
      height: trainingScale.weekStripCell,
      borderRadius: theme.radii.mixTag,
      backgroundColor: theme.colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    done: {
      backgroundColor: theme.colors.done,
    },
    now: {
      backgroundColor: 'transparent',
      borderWidth: theme.sizes.mixStatusRing,
      borderColor: theme.colors.done,
    },
  });
