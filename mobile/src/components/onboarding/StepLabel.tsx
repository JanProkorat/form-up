import { StyleSheet, View } from 'react-native';

import { SectionLabel } from '@/components/ui';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type StepLabelProps = {
  label: string;
  /** Muted text at the right edge: "Optional", a readout or a short note. */
  aside?: string;
};

/** The small uppercase caption above a control, with an optional note at the right. */
export function StepLabel({ label, aside }: StepLabelProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <SectionLabel>{label}</SectionLabel>
      </View>
      {aside ? (
        <Text variant="mixSub" color="mu" style={styles.aside}>
          {aside}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    label: {
      flexShrink: 1,
    },
    aside: {
      flex: 1,
      textAlign: 'right',
    },
  });
