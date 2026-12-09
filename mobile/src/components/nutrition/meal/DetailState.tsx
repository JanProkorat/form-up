import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/nutrition/day/MixHeader';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DetailStateProps = {
  kind: 'pending' | 'notFound' | 'error' | 'offline';
  title?: string;
  body?: string;
  onBack: () => void;
  onRetry?: () => void;
};

/** Full-screen loading, not-found or error state of a detail screen, always with a way back. */
export function DetailState({ kind, title, body, onBack, onRetry }: DetailStateProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  if (kind === 'offline') {
    return <PlanState kind="offline" onBack={onBack} />;
  }

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap}>
      <View style={styles.header}>
        <MixHeader title={t('nutritionMeal.title')} backLabel={t('onboarding.back')} onBack={onBack} />
        <OfflineBanner />
      </View>
      <View style={styles.state}>
        {kind === 'pending' ? (
          <ActivityIndicator color={theme.colors.mu} />
        ) : (
          <>
            <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
              {title}
            </Text>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {body}
            </Text>
            {kind === 'error' && onRetry ? (
              <Button label={t('nutritionMeal.retry')} onPress={onRetry} />
            ) : (
              <Button label={t('nutritionMeal.back')} variant="soft" onPress={onBack} />
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    header: {
      gap: theme.spacing.lg,
    },
    state: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      gap: theme.spacing.xl,
    },
    centered: {
      textAlign: 'center',
    },
  });
