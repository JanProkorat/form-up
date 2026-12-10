import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type UiChipProps = {
  label: string;
  /** Ink-filled when on, hairline outline when off. */
  selected?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  size?: 'default' | 'small';
  style?: StyleProp<ViewStyle>;
};

/** Mix filter chip (board `.chip`). */
export function Chip({ label, selected = false, onPress, icon, size = 'default', style }: UiChipProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const small = size === 'small';

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { selected } : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        small ? styles.small : styles.regular,
        selected ? styles.on : styles.off,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? <View>{icon}</View> : null}
      <Text variant={small ? 'mixChipSmall' : 'mixChip'} color={selected ? 'onAct' : 'ink'}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: theme.spacing.snug,
      borderRadius: theme.radii.mixChip,
    },
    regular: {
      height: theme.sizes.mixChip,
      paddingHorizontal: theme.spacing.lg,
    },
    small: {
      height: theme.sizes.mixChipSmall,
      paddingHorizontal: theme.spacing.md,
    },
    on: {
      backgroundColor: theme.colors.act,
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.act,
    },
    off: {
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
