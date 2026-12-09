import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type ProgressSegmentsProps = {
  /** Number of segments. */
  total: number;
  /** How many segments, from the left, are filled. */
  filled: number;
};

/** Row of equal bars, filled ink up to `filled` (board `.seg`). */
export function ProgressSegments({ total, filled }: ProgressSegmentsProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.progress', { done: filled, total })}
      accessibilityValue={{ min: 0, max: total, now: filled }}
      style={styles.row}
    >
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.bar, index < filled && styles.on]} />
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: theme.spacing.hair + 2,
    },
    bar: {
      flex: 1,
      height: theme.sizes.mixSegmentBar,
      borderRadius: theme.sizes.mixSegmentBar / 2,
      backgroundColor: theme.colors.soft,
    },
    on: {
      backgroundColor: theme.colors.act,
    },
  });
