import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type StepperProps = {
  /** Number shown in the display font. */
  value: number;
  /** Small caption under the number, such as the unit. */
  unit?: string;
  onIncrement: () => void;
  onDecrement: () => void;
  canIncrement?: boolean;
  canDecrement?: boolean;
};

/** Big minus / number / plus control (board `.stp`). */
export function Stepper({
  value,
  unit,
  onIncrement,
  onDecrement,
  canIncrement = true,
  canDecrement = true,
}: StepperProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const styles = makeStyles(theme);
  // Locale decimal separator: "97,5" in cs/de, "97.5" in en.
  const shown = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(value);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.decrease')}
        accessibilityState={{ disabled: !canDecrement }}
        disabled={!canDecrement}
        onPress={onDecrement}
        style={[styles.button, !canDecrement && styles.disabled]}
      >
        <SymbolView name="minus" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.mixStepperGlyph} />
      </Pressable>
      <View accessible accessibilityRole="adjustable" accessibilityValue={{ text: unit ? `${shown} ${unit}` : shown }} style={styles.value}>
        <Text variant="mixNum">{shown}</Text>
        {unit ? (
          <Text variant="mixSectionLabel" color="mu">
            {unit}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.increase')}
        accessibilityState={{ disabled: !canIncrement }}
        disabled={!canIncrement}
        onPress={onIncrement}
        style={[styles.button, !canIncrement && styles.disabled]}
      >
        <SymbolView name="plus" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.mixStepperGlyph} />
      </Pressable>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: theme.spacing.xs,
      borderRadius: theme.radii.mixHero,
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    button: {
      width: theme.sizes.mixStepperButton,
      height: theme.sizes.mixStepperButton,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
    value: {
      alignItems: 'center',
    },
  });
