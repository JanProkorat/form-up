import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { IconButton } from './IconButton';

type PageTopProps = {
  title: string;
  /** Label of the back or close button. */
  actionLabel: string;
  onAction: () => void;
  /** `back` puts the chevron before the title; `close` puts the X after it (board `SessionSummary`). */
  mode?: 'back' | 'close';
  trailing?: ReactNode;
};

/** Page header row: the back or close button always sits beside the screen title (board `.ptop`). */
export function PageTop({ title, actionLabel, onAction, mode = 'back', trailing }: PageTopProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const action = (
    <IconButton symbol={mode === 'back' ? 'chevron.left' : 'xmark'} label={actionLabel} onPress={onAction} />
  );

  return (
    <View style={styles.row}>
      {mode === 'back' ? action : null}
      <Text variant="mixH1" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {trailing}
      {mode === 'close' ? action : null}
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
