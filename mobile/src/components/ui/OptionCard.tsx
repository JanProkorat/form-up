import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type OptionCardProps = {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
  /** Leading element, such as an icon tile. */
  leading?: ReactNode;
};

/** Selectable row with a radio dot; the selected one gets a 2px ink ring (board `.opt`). */
export function OptionCard({ title, subtitle, selected, onPress, leading }: OptionCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, selected && styles.on, pressed && styles.pressed]}
    >
      {leading}
      <View style={styles.text}>
        <Text variant="mixCardTitle" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="mixSub" color="mu">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[styles.radio, selected && styles.radioOn]} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixOptionMin,
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.mixOption,
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.line,
    },
    on: {
      borderColor: theme.colors.act,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    text: {
      flex: 1,
      minWidth: 0,
    },
    radio: {
      width: theme.sizes.mixRadio,
      height: theme.sizes.mixRadio,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.mu,
    },
    radioOn: {
      borderWidth: theme.sizes.mixRadioDot,
      borderColor: theme.colors.act,
    },
  });
