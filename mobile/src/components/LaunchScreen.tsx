import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { LaunchWordmark } from '@/components/LaunchWordmark';
import { launchMotion, sizes, useTheme } from '@/theme';

type Props = {
  /** True once the app can show its first real screen; the overlay then fades out. */
  ready: boolean;
  onExited: () => void;
};

/** Full-screen launch animation (board Launch): plays once, holds the last frame, fades out when `ready`. */
export function LaunchScreen({ ready, onExited }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? launchMotion.total : 0);
  const opacity = useSharedValue(1);
  const [played, setPlayed] = useState(reduceMotion);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    progress.set(
      withTiming(
        launchMotion.total,
        { duration: launchMotion.total, easing: Easing.linear },
        (finished) => {
          if (finished) {
            scheduleOnRN(setPlayed, true);
          }
        },
      ),
    );
  }, [reduceMotion, progress]);

  useEffect(() => {
    if (!(played && ready)) {
      return;
    }
    if (reduceMotion) {
      onExited();
      return;
    }
    opacity.set(
      withTiming(
        0,
        { duration: launchMotion.exitDuration, easing: Easing.out(Easing.quad) },
        (finished) => {
          if (finished) {
            scheduleOnRN(onExited);
          }
        },
      ),
    );
  }, [played, ready, reduceMotion, opacity, onExited]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('launch.a11yLabel')}
      style={[
        styles.overlay,
        { backgroundColor: theme.colors.bg, gap: sizes.launchStackGap },
        containerStyle,
      ]}
    >
      <LaunchWordmark progress={progress} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
