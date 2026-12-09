import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type SheetProps = {
  visible: boolean;
  title: string;
  /** Called for the X button, a tap on the backdrop and the Android back gesture. */
  onClose: () => void;
  children: ReactNode;
};

const SLIDE_MS = 260;
const FADE_MS = 200;
/** Off-screen start distance; larger than any sheet, so it always begins fully hidden. */
const HIDDEN_OFFSET = 900;

/** Bottom sheet: slides up, tap-away and X close, grab handle, title row. */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets.bottom);
  // Stays mounted after `visible` turns false until the exit animation has finished.
  const [exited, setExited] = useState(!visible);
  const [slide] = useState(() => new Animated.Value(HIDDEN_OFFSET));
  const [fade] = useState(() => new Animated.Value(0));
  const mounted = visible || !exited;

  useEffect(() => {
    const animation = Animated.parallel(
      visible
        ? [
            Animated.timing(slide, { toValue: 0, duration: SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
          ]
        : [
            Animated.timing(slide, { toValue: HIDDEN_OFFSET, duration: SLIDE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
            Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
          ],
    );
    animation.start(({ finished }) => {
      if (finished) setExited(!visible);
    });
    return () => animation.stop();
  }, [visible, slide, fade]);

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: fade }]}>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={title}
          style={[styles.sheet, { transform: [{ translateY: slide }] }]}
        >
          <View style={styles.grab} />
          <View style={styles.header}>
            <Text variant="mixH2" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={theme.spacing.xs}
              onPress={onClose}
              style={styles.close}
            >
              <SymbolView
                name="xmark"
                weight="semibold"
                tintColor={theme.colors.ink}
                size={theme.sizes.mixCloseGlyph}
              />
            </Pressable>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (theme: Theme, bottomInset: number) =>
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    scrim: {
      backgroundColor: theme.colors.scrim,
    },
    sheet: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.sm,
      paddingHorizontal: theme.spacing.xl,
      paddingBottom: Math.max(bottomInset, theme.spacing.huge),
      borderTopLeftRadius: theme.radii.mixSheet,
      borderTopRightRadius: theme.radii.mixSheet,
      backgroundColor: theme.colors.sf,
    },
    grab: {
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
      textTransform: 'uppercase',
      color: theme.colors.ink,
    },
    close: {
      width: theme.sizes.mixClose,
      height: theme.sizes.mixClose,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
