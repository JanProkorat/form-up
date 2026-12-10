import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';


type TrainingStateProps = {
  kind: 'pending' | 'empty' | 'error' | 'offline';
  title?: string;
  body?: string;
  /** Leave out on the tab root: there is nothing to go back to. */
  onBack?: () => void;
  onRetry?: () => void;
};

/** Full-screen loading, empty, not-found, error or not-saved-offline state of a training screen. */
export function TrainingState({ kind, title, body, onBack, onRetry }: TrainingStateProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const heading = kind === 'offline' ? t('offline.notSaved.title') : title;
  const message = kind === 'offline' ? t('offline.notSaved.body') : body;

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap}>
      {onBack ? <MixHeader title={heading ?? ''} backLabel={t('training.back')} onBack={onBack} /> : <OfflineBanner />}
      <View style={styles.state}>
        {kind === 'pending' ? (
          <ActivityIndicator color={theme.colors.ink} />
        ) : (
          <>
            {onBack ? null : (
              <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
                {heading}
              </Text>
            )}
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {message}
            </Text>
            {kind === 'error' && onRetry ? <Button label={t('training.retry')} onPress={onRetry} /> : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    state: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.xl,
    },
    centered: {
      textAlign: 'center',
    },
  });
