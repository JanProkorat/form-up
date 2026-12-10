import { useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { RoundButton } from '@/components/nutrition/day/RoundButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DetailLayoutProps = {
  heroHeight: number;
  imageUri?: string;
  backLabel: string;
  onBack: () => void;
  /** Screen title shown beside the back button; the back button never stands alone. */
  title?: string;
  /** Round controls at the end of the top bar. */
  actions?: ReactNode;
  /** Floating buttons at the bottom of the screen. */
  footer?: ReactNode;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  children: ReactNode;
};

/** Green hero under floating round controls, with the content on a rounded sheet that overlaps it. */
export function DetailLayout({
  heroHeight,
  imageUri,
  backLabel,
  onBack,
  title,
  actions,
  footer,
  scrollRef,
  children,
}: DetailLayoutProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme);
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false });
  const barHeight = insets.top + theme.spacing.headerTop + theme.sizes.mixButton + theme.spacing.md;
  const backdropOpacity = scrollY.interpolate({
    inputRange: [0, Math.max(heroHeight - theme.sizes.heroOverlap - barHeight, 1)],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: footer ? theme.sizes.heroActionClearance + insets.bottom : insets.bottom }}
      >
        <View style={[styles.hero, { height: heroHeight, paddingTop: insets.top + theme.spacing.headerTop + theme.sizes.mixButton }]}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} contentFit="cover" style={styles.image} accessibilityIgnoresInvertColors />
          ) : (
            <SymbolView name="fork.knife" tintColor={theme.colors.nutrition} size={theme.sizes.heroGlyph} />
          )}
        </View>
        <View style={styles.sheet}>
          <OfflineBanner />
          {children}
        </View>
      </ScrollView>

      <Animated.View
        pointerEvents="none"
        style={[styles.backdrop, { height: barHeight, opacity: backdropOpacity }]}
      />
      <View style={[styles.topBar, { top: insets.top + theme.spacing.headerTop }]}>
        <View style={styles.back}>
          <RoundButton symbol="chevron.left" label={backLabel} onPress={onBack} />
          {title ? (
            <Text variant="mixH2" accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {title}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>{actions}</View>
      </View>

      {footer ? (
        <View
          pointerEvents="none"
          style={[styles.fade, { height: theme.sizes.heroActionClearance + insets.bottom }]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="detailFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.colors.bg} stopOpacity={0} />
                <Stop offset="0.55" stopColor={theme.colors.bg} stopOpacity={1} />
                <Stop offset="1" stopColor={theme.colors.bg} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#detailFade)" />
          </Svg>
        </View>
      ) : null}

      {footer ? <View style={[styles.footer, { bottom: insets.bottom + theme.spacing.xxl }]}>{footer}</View> : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    hero: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.gT,
    },
    image: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    sheet: {
      marginTop: -theme.sizes.heroOverlap,
      gap: theme.spacing.md,
      paddingTop: theme.spacing.cardInset,
      paddingHorizontal: theme.spacing.xl,
      borderTopLeftRadius: theme.radii.mixSheet,
      borderTopRightRadius: theme.radii.mixSheet,
      backgroundColor: theme.colors.bg,
    },
    topBar: {
      position: 'absolute',
      left: theme.spacing.xl,
      right: theme.spacing.xl,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.colors.bg,
    },
    back: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    actions: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
    },
    fade: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
    },
    footer: {
      position: 'absolute',
      left: theme.spacing.xl,
      right: theme.spacing.xl,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
  });
