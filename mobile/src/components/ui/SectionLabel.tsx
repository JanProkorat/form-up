import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type SectionLabelProps = {
  children: string;
};

/** Small uppercase group heading above a card (board `.blk-tl`). */
export function SectionLabel({ children }: SectionLabelProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Text variant="mixSectionLabel" color="mu" accessibilityRole="header" style={styles.label}>
      {children}
    </Text>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    label: {
      textTransform: 'uppercase',
      paddingTop: theme.spacing.hair,
      paddingBottom: theme.spacing.xs,
    },
  });
