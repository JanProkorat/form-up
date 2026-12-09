import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { PasswordRules, passwordMeetsRules } from '@/components/PasswordRules';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, FormField } from '@/components/ui';
import { useChangePassword } from '@/hooks/useChangePassword';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Change password: current password, then the new one twice, with the rules ticking off live. */
export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    if (change.isSuccess) router.back();
  }, [change.isSuccess, router]);

  const mismatch = confirm.length > 0 && next !== confirm;
  const canSubmit =
    current.length > 0 && passwordMeetsRules(next) && next === confirm && !change.isPending;

  const submit = () => {
    if (!canSubmit) return;
    change.submit({ currentPassword: current, newPassword: next });
  };

  const toggle = (
    <Pressable
      accessibilityRole="button"
      hitSlop={theme.spacing.xs}
      onPress={() => setShowPasswords((shown) => !shown)}
    >
      <Text variant="mixButton" style={styles.toggle}>
        {showPasswords ? t('settings.password.hide') : t('settings.password.show')}
      </Text>
    </Pressable>
  );

  const secure = {
    secureTextEntry: !showPasswords,
    autoCapitalize: 'none',
    autoCorrect: false,
  } as const;

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader
        title={t('settings.password.title')}
        backLabel={t('settings.back')}
        onBack={() => router.back()}
        trailing={toggle}
      />

      <View style={styles.form}>
        <FormField
          {...secure}
          label={t('settings.password.current')}
          value={current}
          onChangeText={(value) => {
            setCurrent(value);
            if (change.failure) change.reset();
          }}
          error={change.failure === 'invalidCurrent' ? t('settings.password.errors.invalidCurrent') : undefined}
          autoComplete="current-password"
          textContentType="password"
        />
        <FormField
          {...secure}
          label={t('settings.password.new')}
          value={next}
          onChangeText={setNext}
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <PasswordRules password={next} variant="list" />
        <FormField
          {...secure}
          label={t('settings.password.confirm')}
          value={confirm}
          onChangeText={setConfirm}
          error={mismatch ? t('settings.password.mismatch') : undefined}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        {change.failure && change.failure !== 'invalidCurrent' ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {t(`settings.password.errors.${change.failure}`)}
          </Text>
        ) : null}
      </View>

      <Button size="full" label={t('settings.password.submit')} onPress={submit} disabled={!canSubmit} />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.xxxl,
    },
    form: {
      gap: theme.spacing.xl,
    },
    toggle: {
      textDecorationLine: 'underline',
    },
  });
