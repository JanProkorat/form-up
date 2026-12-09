import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { RoundButton } from './RoundButton';

export type ScreenBarProps = {
  title: string;
  /** Without it the bar has no back button (a tab root). */
  onBack?: () => void;
  backLabel?: string;
  /** Element between the back button and the title, such as an avatar or role disc. */
  leading?: ReactNode;
  /** Element at the right edge, such as a round action button. */
  trailing?: ReactNode;
  /** Makes the title tappable, for a title that switches between two views. */
  onTitlePress?: () => void;
  titleHint?: string;
};

/** Screen title row of the Mix boards: back circle, optional leading element, display title, trailing action. */
export function ScreenBar({
  title,
  onBack,
  backLabel,
  leading,
  trailing,
  onTitlePress,
  titleHint,
}: ScreenBarProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  const heading = (
    <Text variant="mixH1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
      {title}
    </Text>
  );

  return (
    <View style={styles.row}>
      {onBack ? <RoundButton icon="chevron.left" label={backLabel ?? ''} onPress={onBack} /> : null}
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
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixSegment + theme.spacing.xl,
    },
    titleSlot: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      color: theme.colors.ink,
    },
  });
