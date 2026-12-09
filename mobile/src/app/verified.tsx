import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { isClientProfile } from '@/api/profile';
import { Screen } from '@/components/Screen';
import { StatusHero } from '@/components/StatusHero';
import { VerifiedNextSteps } from '@/components/VerifiedNextSteps';
import { Button } from '@/components/ui';
import { useProfile } from '@/hooks/useProfile';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export default function VerifiedScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { data: profile } = useProfile();
  const name = profile?.firstName?.trim();
  // Coaches and clients who already finished onboarding get the same confirmation
  // but not the new-account next steps.
  const isClient = profile ? isClientProfile(profile) : true;
  const showNextSteps = isClient && !profile?.isOnboardingComplete;

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.xs} bottomInset={theme.spacing.xxxl}>
      <View style={styles.main}>
        <StatusHero
          symbol="checkmark"
          tone="done"
          title={t('verified.title')}
          body={name ? t('verified.welcome', { name }) : t('verified.welcomeAnonymous')}
        />
        {showNextSteps ? <VerifiedNextSteps /> : null}
      </View>
      <Button
        label={showNextSteps ? t('verified.cta') : t('verified.continue')}
        size="full"
        onPress={() => useAuthStore.getState().acknowledgeVerified()}
      />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    main: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.xl,
    },
  });
