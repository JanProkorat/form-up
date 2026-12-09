import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type AreaDiscProps = {
  /** Initials shown instead of the dumbbell, such as a coach's. */
  initials?: string;
};

/** Small training-orange disc with a dumbbell or initials (board `.dc.o.sm`). */
export function AreaDisc({ initials }: AreaDiscProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.disc}>
      {initials ? (
        <Text variant="mixButtonSmall" color="onTraining">
          {initials}
        </Text>
      ) : (
        <SymbolView name="dumbbell.fill" weight="semibold" tintColor={theme.colors.onTraining} size={theme.sizes.mixStepperGlyph - 6} />
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    disc: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.training,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
