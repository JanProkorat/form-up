import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { LogoMark } from '@/components/LogoMark';
import { launchMotion, sizes, useTheme } from '@/theme';

const settleEase = Easing.bezierFn(0.3, 0, 0.2, 1);
/** The Launch board draws the mark at four times the launch mark size. */
const MARK_SCALE = 4;

type Props = {
  /** Elapsed launch time in ms. */
  progress: SharedValue<number>;
};

/** Launch variant of the logo: the checklist mark draws in, then the FORM UP name fades in below it. */
export function LaunchWordmark({ progress }: Props) {
  const theme = useTheme();

  const nameStyle = useAnimatedStyle(() => {
    const raw = (progress.get() - launchMotion.wordmarkStart) / launchMotion.wordmarkDuration;
    return { opacity: raw <= 0 ? 0 : raw >= 1 ? 1 : settleEase(raw) };
  });

  return (
    <>
      <LogoMark
        progress={progress}
        width={sizes.launchMarkWidth * MARK_SCALE}
        height={sizes.launchMarkHeight * MARK_SCALE}
      />
      <Animated.Text numberOfLines={1} style={[theme.typography.mixNum, styles.name, { color: theme.colors.ink }, nameStyle]}>
        Form Up
      </Animated.Text>
    </>
  );
}

const styles = StyleSheet.create({
  name: {
    textTransform: 'uppercase',
  },
});
