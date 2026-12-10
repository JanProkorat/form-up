import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { FORMAT_COLOURS, FORMAT_ICONS, FORMAT_KEYS, formatMinutes } from './model';
import type { PlannedWorkout } from './model';

type FormatChipProps = {
  workout: Pick<PlannedWorkout, 'format' | 'config'>;
};

/** The format's name and headline number, such as "AMRAP · 12 min", in the format's own colour and icon. */
export function FormatChip({ workout }: FormatChipProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const colours = FORMAT_COLOURS[workout.format];
  const minutes = formatMinutes(workout.format, workout.config);
  const name = t(`training.format.${FORMAT_KEYS[workout.format]}`);
  const label = minutes === undefined ? name : t('training.format.withMinutes', { name, minutes });

  return (
    <View style={[styles.chip, { backgroundColor: theme.colors[colours.soft] }]}>
      <SymbolView name={FORMAT_ICONS[workout.format]} weight="semibold" tintColor={theme.colors[colours.ink]} size={theme.sizes.mixTagDot * 1.5} />
      <Text variant="mixPill" color={colours.ink} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: theme.spacing.xxs,
      height: theme.sizes.mixTag,
      paddingHorizontal: theme.spacing.sm,
      borderRadius: theme.radii.mixTag,
    },
  });
