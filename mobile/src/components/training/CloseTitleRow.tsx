import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { IconButton } from './IconButton';

type CloseTitleRowProps = {
  title: string;
  closeLabel: string;
  onClose: () => void;
};

/** Title with the close button after it (board `SessionSummary`); screens with a back button use `MixHeader`. */
export function CloseTitleRow({ title, closeLabel, onClose }: CloseTitleRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <Text variant="mixH1" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <IconButton symbol="xmark" label={closeLabel} onPress={onClose} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      marginBottom: theme.spacing.snug,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
