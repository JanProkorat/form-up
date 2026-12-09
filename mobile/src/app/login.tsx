import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { classifyLoginError, login } from '@/api/auth';
import { AuthField } from '@/components/AuthField';
import { PasswordField } from '@/components/PasswordField';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TextLink } from '@/components/TextLink';
import { Wordmark } from '@/components/Wordmark';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type Credentials = { email: string; password: string };

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

export default function LoginScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const passwordRef = useRef<TextInputInstance>(null);
  const params = useLocalSearchParams<{ email?: string; registered?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');

  const mutation = useMutation({
    mutationFn: async ({ email: address, password: secret }: Credentials) => {
      const tokens = await login(address, secret);
      await useAuthStore.getState().login(tokens.accessToken, tokens.refreshToken);
    },
  });

  const address = email.trim();
  const canSubmit = EMAIL_PATTERN.test(address) && password.length > 0;

  const submit = () => {
    if (mutation.isPending || !canSubmit) return;
    mutation.mutate({ email: address, password });
  };

  const edited = () => {
    if (mutation.isError) mutation.reset();
  };

  const failure = mutation.isError ? classifyLoginError(mutation.error) : null;
  const credentialsInvalid = failure === 'invalidCredentials';

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen
        scroll
        gutter={theme.spacing.xl}
        topGap={theme.spacing.huge}
        bottomInset={theme.spacing.xxxl}
        contentStyle={styles.content}
      >
        <View style={styles.form}>
          <Wordmark />
          <Text variant="mixH1" accessibilityRole="header">
            {t('auth.login.title')}
          </Text>
          <AuthField
            label={t('auth.login.email')}
            placeholder={t('auth.login.emailPlaceholder')}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              edited();
            }}
            invalid={credentialsInvalid}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <PasswordField
            label={t('auth.login.password')}
            showLabel={t('auth.login.showPassword')}
            hideLabel={t('auth.login.hidePassword')}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              edited();
            }}
            invalid={credentialsInvalid}
            inputRef={passwordRef}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <TextLink label={t('auth.login.forgotPassword')} style={styles.forgot} />
          <Button
            label={t('auth.login.submit')}
            size="full"
            onPress={submit}
            disabled={mutation.isPending || !canSubmit}
          />
          {params.registered === '1' && !failure ? (
            <Text variant="mixSub" color="mu" accessibilityRole="alert">
              {t('auth.login.registeredNotice')}
            </Text>
          ) : null}
          {failure ? (
            <Text variant="mixSub" color="redI" accessibilityRole="alert">
              {t(`auth.login.errors.${failure}`)}
            </Text>
          ) : null}
        </View>
        <View style={styles.footer}>
          <Text variant="mixBody" color="mu">
            {t('auth.login.newHere')}
          </Text>
          <TextLink label={t('auth.login.createAccount')} onPress={() => router.push('/register')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    content: {
      flexGrow: 1,
      justifyContent: 'space-between',
    },
    form: {
      gap: theme.spacing.xl,
    },
    forgot: {
      alignSelf: 'flex-end',
    },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      columnGap: theme.spacing.xs,
      paddingTop: theme.spacing.xxxl,
    },
  });
