import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { RoundButton } from '@/components/nutrition/day/RoundButton';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type MixHeaderProps = {
  title: string;
  backLabel: string;
  onBack: () => void;
  /** Control at the end of the row, such as a more button. */
  trailing?: ReactNode;
};

/** Back button with the screen title beside it, as on the Mix boards. */
export function MixHeader({ title, backLabel, onBack, trailing }: MixHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <RoundButton symbol="chevron.left" label={backLabel} onPress={onBack} />
      <Text variant="mixH1" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xxs,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
