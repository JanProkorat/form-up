import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type BackTitleRowProps = {
  /** Spoken label of the round back button. */
  backLabel: string;
  /** Screen title shown beside the button. */
  title: string;
  onBack: () => void;
};

/** Pushed-screen header of the start flow: round back button with the screen title beside it (board `.ptop`). */
export function BackTitleRow({ backLabel, title, onBack }: BackTitleRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}>
        <SymbolView name="chevron.left" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.backIcon} />
      </Pressable>
      <Text variant="mixDl" accessibilityRole="header" numberOfLines={2} style={styles.title}>
        {title}
      </Text>
    </View>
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
    back: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
