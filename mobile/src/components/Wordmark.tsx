import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LogoMark } from '@/components/LogoMark';
import { sizes, useTheme } from '@/theme';

type WordmarkProps = {
  /** Multiple of the launch mark size; 2 is the sign-in and coach-pending logo. */
  scale?: number;
};

/** Form Up checklist logo as the Mix boards draw it on the start screens. */
export function Wordmark({ scale = 2 }: WordmarkProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('launch.a11yLabel')}>
      <LogoMark
        width={sizes.launchMarkWidth * scale}
        height={sizes.launchMarkHeight * scale}
        palette={{
          top: colors.wordmarkMarkTop,
          bottom: colors.wordmarkMarkBottom,
          ring: colors.launchRing,
          tick: colors.onAccent,
        }}
      />
    </View>
  );
}
