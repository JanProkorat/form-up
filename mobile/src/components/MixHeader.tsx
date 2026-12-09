import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/BackButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { GhostNumber } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type MixHeaderProps = {
  title: string;
  /** Without it the header has no back button (a tab root). */
  onBack?: () => void;
  backLabel?: string;
  /** Element between the back button and the title, such as an avatar or role disc. */
  leading?: ReactNode;
  /** Element at the right edge, such as a text action. */
  trailing?: ReactNode;
  /** Makes the title tappable, for a title that switches between two views. */
  onTitlePress?: () => void;
  titleHint?: string;
  /** `close` shows an X instead of the back chevron. */
  icon?: 'back' | 'close';
  /** Giant faint number behind the title; the Today board uses the step the client is on. */
  ghost?: string | number;
  /** Extra space above the title row, on top of the safe-area gap. */
  topGap?: number;
  /** False when the screen draws its own offline banner under the header. */
  offlineBanner?: boolean;
};

/** Mix screen header: round back button with the large screen title beside it. */
export function MixHeader({
  title,
  onBack,
  backLabel,
  leading,
  trailing,
  onTitlePress,
  titleHint,
  icon,
  ghost,
  topGap = 0,
  offlineBanner = true,
}: MixHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  const heading = (
    <Text variant="mixH1" accessibilityRole="header">
      {title}
    </Text>
  );

  return (
    <View style={styles.root}>
      {ghost !== undefined ? <GhostNumber>{ghost}</GhostNumber> : null}
      <View style={[styles.row, topGap > 0 && { paddingTop: theme.spacing.safeAreaGap + topGap }]}>
        {onBack ? <BackButton label={backLabel ?? ''} onPress={onBack} icon={icon} /> : null}
        {leading}
        {onTitlePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityHint={titleHint}
            onPress={onTitlePress}
            style={styles.titleSlot}
          >
            {heading}
          </Pressable>
        ) : (
          <View style={styles.titleSlot}>{heading}</View>
        )}
        {trailing}
      </View>
      {offlineBanner ? <OfflineBanner short /> : null}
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
    titleSlot: {
      flex: 1,
      minWidth: 0,
    },
  });
