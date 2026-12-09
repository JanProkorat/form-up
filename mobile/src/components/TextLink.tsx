import { Pressable, StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type TextLinkProps = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Bold underlined ink link (board `.link`). */
export function TextLink({ label, onPress, disabled = false, style }: TextLinkProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={theme.spacing.xs}
      onPress={onPress}
      style={[styles.link, style]}
    >
      <Text variant="mixButtonSmall" style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    link: {
      minHeight: theme.sizes.mixChipSmall,
      justifyContent: 'center',
    },
    label: {
      textDecorationLine: 'underline',
    },
  });
