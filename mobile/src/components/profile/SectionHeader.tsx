import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type SectionHeaderProps = {
  title: string;
  /** Element at the right end of the header, such as an Edit link. */
  trailing?: ReactNode;
};

/** Small uppercase label above a card (board `.blk-tl`). */
export function SectionHeader({ title, trailing }: SectionHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const heading = (
    <Text variant="mixSectionLabel" color="mu" accessibilityRole="header" style={styles.title}>
      {title}
    </Text>
  );

  if (!trailing) return heading;

  return (
    <View style={styles.row}>
      {heading}
      <View style={styles.trailing}>{trailing}</View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    title: {
      textTransform: 'uppercase',
      paddingHorizontal: theme.spacing.xxs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    trailing: {
      marginLeft: 'auto',
      paddingHorizontal: theme.spacing.xxs,
    },
  });
