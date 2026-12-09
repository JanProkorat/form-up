import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type StepperRowProps = {
  label: string;
  /** The value as shown, or `null` while there is none yet. */
  display: string | null;
  unit: string;
  /** Adds the "Optional" tag under the label. */
  optional?: boolean;
  /** Draws the hairline above the row; the first row of a card leaves it off. */
  divider?: boolean;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
};

const NO_VALUE = '–';

/** One card row: the label at the left, minus, number with its unit, and plus at the right (board `.stp-row`). */
export function StepperRow({
  label,
  display,
  unit,
  optional = false,
  divider = false,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
}: StepperRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  const button = (kind: 'minus' | 'plus', enabled: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(kind === 'minus' ? 'onboarding.decrease' : 'onboarding.increase', { field: label })}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={[styles.button, !enabled && styles.disabled]}
    >
      <SymbolView name={kind} weight="medium" tintColor={theme.colors.ink} size={theme.sizes.mixIconTileGlyph} />
    </Pressable>
  );

  return (
    <View style={[styles.row, divider && styles.divider]}>
      <View style={styles.label}>
        <Text variant="mixCardTitle" numberOfLines={2}>
          {label}
        </Text>
        {optional ? (
          <View style={styles.optional}>
            <Text variant="mixSub" color="ink">
              {t('onboarding.optional')}
            </Text>
          </View>
        ) : null}
      </View>
      {button('minus', canDecrease, onDecrease)}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: display === null ? t('onboarding.notSet') : `${display} ${unit}` }}
        style={styles.value}
      >
        <Text variant="mixNumSmall">{display ?? NO_VALUE}</Text>
        <Text variant="mixSectionLabel" color="mu">
          {unit}
        </Text>
      </View>
      {button('plus', canIncrease, onIncrease)}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
      paddingVertical: theme.spacing.lg,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    label: {
      flex: 1,
      minWidth: 0,
      alignItems: 'flex-start',
      gap: theme.spacing.xxs,
    },
    optional: {
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.hair,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.line,
    },
    button: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.line,
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
    value: {
      minWidth: theme.sizes.mixStepperButton + theme.spacing.huge,
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: theme.spacing.xxs,
    },
  });
