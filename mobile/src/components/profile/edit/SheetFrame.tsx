import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type SheetFrameProps = {
  visible: boolean;
  title: string;
  /** Control at the end of the header, such as the round close button. */
  action?: ReactNode;
  /** Tapping the dimmed backdrop above the sheet also calls onClose. */
  dismissOnBackdrop?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/** Bottom sheet chrome shared by the My info editors: scrim, grab handle and a title row (board `.sheet`). */
export function SheetFrame({ visible, onClose, dismissOnBackdrop = false, ...rest }: SheetFrameProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <FrameContent {...rest} onBackdropPress={dismissOnBackdrop ? onClose : undefined} />
    </Modal>
  );
}

/** The round X that closes a sheet (board `.ib` with the x glyph). */
export function SheetCancel({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      hitSlop={theme.spacing.xs}
      onPress={onPress}
      style={styles.close}
    >
      <SymbolView name="xmark" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.mixCloseGlyph} />
    </Pressable>
  );
}

type FrameContentProps = Omit<SheetFrameProps, 'visible' | 'onClose' | 'dismissOnBackdrop'> & {
  onBackdropPress?: () => void;
};

function FrameContent({ title, action = null, onBackdropPress, children }: FrameContentProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {onBackdropPress ? (
        <Pressable accessible={false} importantForAccessibility="no" onPress={onBackdropPress} style={StyleSheet.absoluteFill} />
      ) : null}
      <View accessibilityViewIsModal accessibilityLabel={title} style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text variant="mixDl" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {action}
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: Theme, insets?: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: theme.colors.scrim,
    },
    sheet: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.sm,
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: Math.max(insets?.bottom ?? 0, theme.spacing.huge),
      borderTopLeftRadius: theme.radii.mixSheet,
      borderTopRightRadius: theme.radii.mixSheet,
      backgroundColor: theme.colors.sf,
    },
    handle: {
      alignSelf: 'center',
      width: theme.sizes.mixGrabWidth,
      height: theme.sizes.mixGrab,
      borderRadius: theme.radii.xs,
      backgroundColor: theme.colors.soft,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    title: {
      flex: 1,
    },
    close: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
