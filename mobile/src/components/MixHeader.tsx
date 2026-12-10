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
  offlineBanner = true,
}: MixHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  // A single word must never be split mid-word: shrink it to one line instead.
  // Multi-word titles keep wrapping onto several lines.
  const singleWord = !/\s/.test(title.trim());
  const heading = (
    <Text
      variant="mixH1"
      accessibilityRole="header"
      {...(singleWord ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : null)}
    >
      {title}
    </Text>
  );

  return (
    <View style={[styles.root, !onBack && styles.tabRoot]}>
      {ghost !== undefined ? <GhostNumber>{ghost}</GhostNumber> : null}
      <View style={styles.row}>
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
    // Tab-root title: the boards' `.top` row has 4 px of side padding inside the 16 px screen gutter.
    tabRoot: {
      paddingHorizontal: theme.spacing.xxs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingTop: theme.spacing.headerTop,
    },
    titleSlot: {
      flex: 1,
      minWidth: 0,
    },
  });
