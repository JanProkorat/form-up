import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PROFILE_QUERY_KEY } from '@/api/profile';
import { classifyResendError, resendVerification } from '@/api/register';
import type { ChangedEmail } from '@/api/register';
import { MixHeader } from '@/components/MixHeader';
import { ChangeEmailSheet } from '@/components/ChangeEmailSheet';
import { Screen } from '@/components/Screen';
import { StatusHero } from '@/components/StatusHero';
import { Text } from '@/components/Text';
import { TextLink } from '@/components/TextLink';
import { Button } from '@/components/ui';
import { useProfile } from '@/hooks/useProfile';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const POLL_INTERVAL_MS = 5000;
const RESEND_COOLDOWN_SECONDS = 60;
const SECONDS_PER_MINUTE = 60;
const EMAIL_APP_URL = Platform.select({ ios: 'message://', default: 'mailto:' });

const formatCountdown = (seconds: number): string => {
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest < 10 ? '0' : ''}${rest}`;
};

export default function CheckEmailScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const queryClient = useQueryClient();
  const focused = useIsFocused();
  const { data: profile } = useProfile({ refetchInterval: focused ? POLL_INTERVAL_MS : false });
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [limitReached, setLimitReached] = useState(false);
  const [resent, setResent] = useState(false);
  const [emailAppUnavailable, setEmailAppUnavailable] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    useAuthStore.getState().markSawUnverified();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const resend = useMutation({
    mutationFn: resendVerification,
    onSuccess: () => {
      setResent(true);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    },
    onError: (error) => {
      const failure = classifyResendError(error);
      if (failure === 'limitReached') setLimitReached(true);
      if (failure === 'alreadyVerified') {
        void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
      }
    },
  });

  const handleEmailChanged = (result: ChangedEmail) => {
    void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
    resend.reset();
    setResent(false);
    setLimitReached(result.remainingResends === 0);
    setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    setSheetOpen(false);
  };

  const handleAlreadyVerified = () => {
    void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
    setSheetOpen(false);
  };

  const resendFailure = resend.isError ? classifyResendError(resend.error) : null;
  const resendBlocked = limitReached || resend.isPending || secondsLeft > 0;

  const openEmailApp = useCallback(async () => {
    try {
      await Linking.openURL(EMAIL_APP_URL);
    } catch {
      setEmailAppUnavailable(true);
    }
  }, []);

  const errorKey =
    resendFailure === 'alreadyVerified' ? null : limitReached ? 'limitReached' : resendFailure;

  return (
    <Screen topGap={theme.spacing.safeAreaGap} gutter={theme.spacing.xl} bottomInset={theme.spacing.xxxl}>
      <MixHeader
        title={t('checkEmail.header')}
        backLabel={t('checkEmail.backSignOut')}
        onBack={() => void useAuthStore.getState().logout()}
        offlineBanner={false}
      />
      <View style={styles.main}>
        <StatusHero
          symbol="envelope"
          title={t('checkEmail.title')}
          body={
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t('checkEmail.sentTo')}{' '}
              <Text variant="mixBodyStrong">{profile?.email ?? ''}</Text>
              {'. '}
              {t('checkEmail.tapIt')}
            </Text>
          }
        />
        <View style={styles.actions}>
          {emailAppUnavailable ? null : (
            <Button label={t('checkEmail.openEmailApp')} size="full" onPress={() => void openEmailApp()} />
          )}
          <Button
            label={
              secondsLeft > 0 && !limitReached
                ? t('checkEmail.resendCountdown', { time: formatCountdown(secondsLeft) })
                : t('checkEmail.resend')
            }
            variant="outlined"
            size="full"
            disabled={resendBlocked}
            onPress={() => resend.mutate()}
          />
          {errorKey ? (
            <Text variant="mixSub" color="redI" accessibilityRole="alert" style={styles.centered}>
              {t(`checkEmail.errors.${errorKey}`)}
            </Text>
          ) : resent && secondsLeft > 0 ? (
            <Text variant="mixSub" color="mu" accessibilityRole="alert" style={styles.centered}>
              {t('checkEmail.resent')}
            </Text>
          ) : null}
          <TextLink label={t('checkEmail.changeEmail')} onPress={() => setSheetOpen(true)} />
        </View>
      </View>
      <ChangeEmailSheet
        visible={sheetOpen}
        currentEmail={profile?.email ?? ''}
        onClose={() => setSheetOpen(false)}
        onChanged={handleEmailChanged}
        onAlreadyVerified={handleAlreadyVerified}
        onLimitReached={() => setLimitReached(true)}
      />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    main: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.xxxl,
    },
    centered: {
      textAlign: 'center',
    },
    actions: {
      alignItems: 'center',
      gap: theme.spacing.xl,
    },
  });
