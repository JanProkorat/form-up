import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/BackButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type MixHeaderProps = {
  title: string;
  backLabel: string;
  onBack: () => void;
  /** Element at the right edge, such as a text action. */
  trailing?: ReactNode;
  /** `close` shows an X instead of the back chevron. */
  icon?: 'back' | 'close';
};

/** Mix screen header: round back button with the large screen title beside it. */
export function MixHeader({ title, backLabel, onBack, trailing, icon }: MixHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <BackButton label={backLabel} onPress={onBack} icon={icon} />
        <Text variant="mixH1" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {trailing}
      </View>
      <OfflineBanner short />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingTop: theme.spacing.safeAreaGap,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
