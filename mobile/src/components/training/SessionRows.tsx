import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { WorkoutFormat } from '@/api/generated';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FormatChip } from './FormatChip';
import { blocksOf, prescription } from './model';
import type { PlannedSession } from './model';

/** The session's blocks as numbered rows: one per exercise, one per timed workout (board `SessionDetail`). */
export function SessionRows({ session }: { session: PlannedSession }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const rows: { key: string; title: string; unit?: string; workout?: (typeof session.workouts)[number] }[] = [];

  for (const block of blocksOf(session)) {
    if (block.kind === 'exercise') {
      rows.push({ key: block.exercise.id, title: block.exercise.name, unit: prescription(block.exercise) });
    } else if (block.workout.format === WorkoutFormat.Standard) {
      for (const exercise of block.workout.exercises) {
        rows.push({ key: exercise.id, title: exercise.name, unit: prescription(exercise) });
      }
    } else {
      rows.push({ key: block.workout.id, title: block.workout.name, workout: block.workout });
    }
  }

  return (
    <View style={styles.card} accessibilityLabel={t('training.session.exercises')}>
      {rows.map((row, index) => (
        <View key={row.key} style={[styles.row, index > 0 && styles.divider]}>
          <View style={styles.step}>
            <Text variant="mixStep" color="rI">
              {String(index + 1)}
            </Text>
          </View>
          <Text variant="mixDlSmall" numberOfLines={2} style={styles.title}>
            {row.title}
          </Text>
          {row.workout ? (
            <FormatChip workout={row.workout} />
          ) : row.unit ? (
            <Text variant="mixSectionLabel" color="mu">
              {row.unit}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.xl,
      paddingHorizontal: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      minHeight: theme.sizes.mixRow,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    step: {
      width: theme.sizes.mixStatusDot,
      height: theme.sizes.mixStatusDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.rT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
