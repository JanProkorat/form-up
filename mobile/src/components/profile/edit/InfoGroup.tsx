import { Children } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SectionHeader } from '@/components/profile/SectionHeader';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type InfoGroupProps = {
  /** Small label at the top of the card. */
  title: string;
  children: ReactNode;
};

/** One Mix card: a section label, then rows with a hairline between them (board `.tl.list`). */
export function InfoGroup({ title, children }: InfoGroupProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const rows = Children.toArray(children);

  return (
    <Card>
      <View style={styles.label}>
        <SectionHeader title={title} />
      </View>
      {rows.map((row, index) => (
        <View key={index} style={index > 0 ? styles.divider : undefined}>
          {row}
        </View>
      ))}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    label: {
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.xxs,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
  });
