import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type FlowHeaderProps = {
  /** Round back button on the left. With `onClose` as well, the close button moves to the right. */
  onBack?: () => void;
  /** Round close button; on the left when there is no back button. */
  onClose?: () => void;
  /** The screen title, always beside the button in the big condensed type: a header is never a lone button. */
  title: string;
  /** "2 / 4" on the right; `label` adds a word before the number ("Day"). `accessibilityLabel` reads it out whole. */
  counter?: { current: number; total: number; label?: string; accessibilityLabel: string };
  /** Segmented progress bar under the row. */
  segments?: { total: number; filled: number; label: string };
};

/** Header of the flow screens: round buttons, an optional title or counter, and an optional segmented progress bar. */
export function FlowHeader({ onBack, onClose, title, counter, segments }: FlowHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const left = onBack ? 'back' : onClose ? 'close' : null;
  const rightClose = Boolean(onBack && onClose);
  const singleWord = !/\s/.test(title.trim());

  const button = (kind: 'back' | 'close') => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={kind === 'back' ? t('questionnaireFill.back') : t('questionnaireFill.close')}
      onPress={kind === 'back' ? onBack : onClose}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <SymbolView
        name={kind === 'back' ? 'chevron.left' : 'xmark'}
        weight="semibold"
        tintColor={theme.colors.ink}
        size={theme.sizes.backIcon}
      />
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {left ? button(left) : null}
        {/* A single word shrinks to one line instead of splitting mid-word; multi-word titles wrap. */}
        <Text
          variant="mixDl"
          accessibilityRole="header"
          numberOfLines={singleWord ? 1 : 3}
          adjustsFontSizeToFit={singleWord}
          minimumFontScale={singleWord ? 0.6 : undefined}
          style={styles.title}
        >
          {title}
        </Text>
        {rightClose ? button('close') : null}
        {counter ? (
          <View accessible accessibilityLabel={counter.accessibilityLabel} style={styles.counter}>
            {counter.label ? (
              <Text variant="mixSectionLabel" color="mu">
                {counter.label}
              </Text>
            ) : null}
            <Text variant="mixNumSmall">{String(counter.current)}</Text>
            <Text variant="mixSectionLabel" color="mu">
              {`/ ${counter.total}`}
            </Text>
          </View>
        ) : null}
      </View>
      {segments ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={segments.label}
          accessibilityValue={{ min: 0, max: segments.total, now: segments.filled }}
          style={styles.segments}
        >
          {Array.from({ length: segments.total }, (_, index) => (
            <View key={index} style={[styles.segment, index < segments.filled && styles.segmentOn]} />
          ))}
        </View>
      ) : null}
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
      minHeight: theme.sizes.mixButton,
    },
    button: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    title: {
      flex: 1,
    },
    counter: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.xxs,
    },
    segments: {
      flexDirection: 'row',
      gap: theme.spacing.hair + 2,
    },
    segment: {
      flex: 1,
      height: theme.sizes.mixSegmentBar,
      borderRadius: theme.sizes.mixSegmentBar / 2,
      backgroundColor: theme.colors.soft,
    },
    // The boards fill finished sections red: red marks progress here, never an action.
    segmentOn: {
      backgroundColor: theme.colors.done,
    },
  });
