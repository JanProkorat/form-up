import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { OfflineBanner } from '@/components/OfflineBanner';
import { ScreenBar } from '@/components/nutrition/plan/ScreenBar';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type PlanStateProps = {
  kind: 'pending' | 'empty' | 'error' | 'offline';
  title?: string;
  body?: string;
  /** Title shown beside the back button, so the way back is never an empty header. */
  screenTitle?: string;
  /** Leave out on a tab root: there is nothing to go back to, so no header back button or Back action. */
  onBack?: () => void;
  onRetry?: () => void;
};

/**
 * Full-screen loading, empty, error or not-saved-offline state of a screen.
 * The offline kind has no Retry: the screen loads by itself once the connection is back.
 */
export function PlanState({ kind, title, body, screenTitle = '', onBack, onRetry }: PlanStateProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  const heading = kind === 'offline' ? t('offline.notSaved.title') : title;
  const message = kind === 'offline' ? t('offline.notSaved.body') : body;

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap}>
      {onBack ? <ScreenBar title={screenTitle} backLabel={t('onboarding.back')} onBack={onBack} /> : <OfflineBanner />}
      <View style={styles.state}>
        {kind === 'pending' ? (
          <ActivityIndicator color={theme.colors.ink} />
        ) : (
          <>
            {kind === 'offline' ? (
              <View style={styles.iconCircle}>
                <SymbolView
                  name="icloud.slash"
                  weight="medium"
                  tintColor={theme.colors.mu}
                  size={theme.sizes.offlineGlyph}
                />
              </View>
            ) : null}
            <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
              {heading}
            </Text>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {message}
            </Text>
            {kind === 'error' && onRetry ? (
              <Button label={t('nutritionPlan.retry')} onPress={onRetry} style={styles.action} />
            ) : onBack ? (
              <Button
                label={t('nutritionPlan.back')}
                variant={kind === 'offline' ? 'soft' : 'ink'}
                onPress={onBack}
                style={styles.action}
              />
            ) : null}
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
    action: {
      alignSelf: 'center',
    },
    iconCircle: {
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      width: theme.sizes.offlineIcon,
      height: theme.sizes.offlineIcon,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
    },
  });
