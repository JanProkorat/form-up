import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { Num } from '@/components/training/Num';
import { Card } from '@/components/ui';
import { trainingScale, useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Everything planned for today is done: a red ring with a tick and "All done" (board `TodayDone`). */
export function DoneCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const label = t('todayMix.running.allDone');

  return (
    <Card padded style={styles.card}>
      <View style={styles.inner}>
        <Svg width={trainingScale.doneRingLarge} height={trainingScale.doneRingLarge} viewBox="0 0 120 120" accessibilityLabel={label}>
          <Circle cx={60} cy={60} r={50} fill="none" stroke={theme.colors.done} strokeWidth={12} />
          <Path
            d="M40 61l14 14 27-29"
            fill="none"
            stroke={theme.colors.done}
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Num title size="doneTitle" color="done" accessibilityRole="header">
          {label}
        </Num>
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      borderRadius: theme.radii.mixHero,
      minHeight: trainingScale.doneCardMin,
      justifyContent: 'center',
    },
    inner: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.xl,
    },
  });
