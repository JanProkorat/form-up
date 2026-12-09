import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type PageHeaderProps = {
  title: string;
  /** Accessible name of the back button. */
  backLabel: string;
  onBack: () => void;
  /** Round buttons on the right, such as the add or edit action. */
  trailing?: ReactNode;
};

// TODO(2584): replace with MixHeader after epic merge (profile screens only; do not reuse elsewhere).
/** Pushed-screen title row (board `.ptop`): round back button with the screen title beside it. */
export function PageHeader({ title, backLabel, onBack, trailing }: PageHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        style={({ pressed }) => [styles.round, pressed && styles.pressed]}
      >
        <SymbolView
          name="chevron.left"
          weight="semibold"
          tintColor={theme.colors.ink}
          size={theme.sizes.backIcon}
        />
      </Pressable>
      <Text variant="mixH1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

export type RoundButtonProps = {
  label: string;
  onPress: () => void;
  children: ReactNode;
};

/** The 44px round icon button of the boards (`.ib`). */
export function RoundButton({ label, onPress, children }: RoundButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingBottom: theme.spacing.snug,
    },
    title: {
      flex: 1,
      minWidth: 0,
      color: theme.colors.ink,
    },
    round: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
