import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type OnboardingHeaderProps = {
  title: string;
  step: number;
  total: number;
  /** Omit on the first step: there is nothing before it to go back to. */
  onBack?: () => void;
};

/** Title with the red step number, and the red progress bar under it. */
export function OnboardingHeader({ title, step, total, onBack }: OnboardingHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  const count = (
    <View style={styles.count} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text variant="mixNumSmall" color="done">
        {String(step)}
      </Text>
      <Text variant="mixStep" color="mu">
        {`/ ${total}`}
      </Text>
    </View>
  );

  return (
    <View style={styles.root}>
      {onBack ? (
        <MixHeader title={title} backLabel={t('onboarding.back')} onBack={onBack} trailing={count} />
      ) : (
        <View style={styles.root}>
          <View style={styles.firstRow}>
            <View style={styles.firstTitle}>
              <Text variant="mixH1" accessibilityRole="header">
                {title}
              </Text>
            </View>
            {count}
          </View>
          <OfflineBanner short />
        </View>
      )}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('onboarding.stepOf', { step, total })}
        accessibilityValue={{ min: 0, max: total, now: step }}
        style={styles.bars}
      >
        {Array.from({ length: total }, (_, index) => (
          <View key={index} style={[styles.bar, index < step && styles.barOn]} />
        ))}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.lg,
    },
    firstRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    firstTitle: {
      flex: 1,
      minWidth: 0,
    },
    count: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.xxs,
    },
    bars: {
      flexDirection: 'row',
      gap: theme.spacing.hair + 2,
    },
    bar: {
      flex: 1,
      height: theme.sizes.mixSegmentBar,
      borderRadius: theme.sizes.mixSegmentBar / 2,
      backgroundColor: theme.colors.soft,
    },
    barOn: {
      backgroundColor: theme.colors.done,
    },
  });
