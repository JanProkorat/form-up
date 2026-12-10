import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { FlowHeader } from '@/components/questionnaire/FlowHeader';
import { GhostNumber } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type FlowFrameProps = {
  header: Parameters<typeof FlowHeader>[0];
  children: ReactNode;
  /** Pinned under the scrolling body: the action button and any message about it. */
  footer: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** Giant faint number behind the header (board `.ghost`). */
  ghost?: string | number;
  /** `red` tints the ghost with the brand red, as on the questionnaire intro board. */
  ghostTone?: 'ink' | 'red';
  /** Footer buttons side by side instead of stacked. */
  footerRow?: boolean;
};

/** The shared screen shell of the questionnaire and photo request flows: header, scrolling body, pinned footer. */
export function FlowFrame({ header, children, footer, contentStyle, ghost, ghostTone = 'ink', footerRow = false }: FlowFrameProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {ghost !== undefined && ghostTone === 'ink' ? <GhostNumber>{ghost}</GhostNumber> : null}
      {ghost !== undefined && ghostTone === 'red' ? (
        <Text
          variant="mixGhost"
          color="done"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.ghostRed}
        >
          {String(ghost)}
        </Text>
      ) : null}
      <View style={styles.header}>
        <FlowHeader {...header} />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, contentStyle]}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {children}
      </ScrollView>
      <View style={[styles.footer, footerRow && styles.footerRow]}>{footer}</View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    ghostRed: {
      position: 'absolute',
      right: theme.sizes.mixGhostOffsetRight,
      top: theme.sizes.mixGhostOffsetTop,
      opacity: theme.opacity.chartBand,
    },
    header: {
      paddingTop: insets.top + theme.spacing.headerTop,
      paddingBottom: theme.spacing.md,
      paddingLeft: insets.left + theme.spacing.xl,
      paddingRight: insets.right + theme.spacing.xl,
    },
    scroll: {
      flex: 1,
    },
    content: {
      gap: theme.spacing.xl,
      paddingTop: theme.spacing.xxs,
      paddingBottom: theme.spacing.xxl,
      paddingLeft: insets.left + theme.spacing.xl,
      paddingRight: insets.right + theme.spacing.xl,
    },
    footer: {
      gap: theme.spacing.xs,
      paddingTop: theme.spacing.md,
      paddingBottom: Math.max(insets.bottom, theme.spacing.xxxl),
      paddingLeft: insets.left + theme.spacing.xl,
      paddingRight: insets.right + theme.spacing.xl,
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
  });
