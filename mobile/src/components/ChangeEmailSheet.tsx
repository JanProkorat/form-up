import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { changeUnverifiedEmail, classifyChangeEmailError } from '@/api/register';
import type { ChangeEmailFailure, ChangedEmail } from '@/api/register';
import { AuthField } from '@/components/AuthField';
import { PasswordField } from '@/components/PasswordField';
import { Text } from '@/components/Text';
import { Button, Sheet } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

/** The backend compares the trimmed address case-insensitively. */
const normalize = (address: string): string => address.trim().toLowerCase();

type ChangeEmailSheetProps = {
  visible: boolean;
  /** The address the account has now; the new one must differ from it. */
  currentEmail: string;
  onClose: () => void;
  onChanged: (result: ChangedEmail) => void;
  /** The account turned out to be verified already. */
  onAlreadyVerified: () => void;
  /** The account has used up its verification emails. */
  onLimitReached: () => void;
};

/** Change-email bottom sheet over the check-email screen (board ChangeEmail). */
export function ChangeEmailSheet({ visible, onClose, ...rest }: ChangeEmailSheetProps) {
  const { t } = useTranslation();

  return (
    <Sheet visible={visible} title={t('changeEmail.title')} onClose={onClose}>
      <SheetContent {...rest} />
    </Sheet>
  );
}

const EMAIL_FAILURES: ChangeEmailFailure[] = ['alreadyInUse', 'invalid'];

function SheetContent({
  currentEmail,
  onChanged,
  onAlreadyVerified,
  onLimitReached,
}: Omit<ChangeEmailSheetProps, 'visible' | 'onClose'>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const mutation = useMutation({
    mutationFn: (input: { newEmail: string; currentPassword: string }) =>
      changeUnverifiedEmail(input.newEmail, input.currentPassword),
    onSuccess: onChanged,
    onError: (error) => {
      const failure = classifyChangeEmailError(error);
      if (failure === 'alreadyVerified') onAlreadyVerified();
      if (failure === 'limitReached') onLimitReached();
    },
  });

  const classified = mutation.isError ? classifyChangeEmailError(mutation.error) : null;
  const failure = classified === 'alreadyVerified' ? null : classified;

  const address = email.trim();
  const canSubmit =
    EMAIL_PATTERN.test(address) &&
    normalize(address) !== normalize(currentEmail) &&
    password.length > 0;

  const submit = () => {
    if (mutation.isPending || mutation.isSuccess || !canSubmit) return;
    mutation.mutate({ newEmail: address, currentPassword: password });
  };

  return (
    <View style={styles.content}>
      <Text variant="mixSub" color="mu">
        {t('changeEmail.explainStart')} <Text variant="mixSubStrong">{currentEmail}</Text>{' '}
        {t('changeEmail.explainEnd')}
      </Text>
      <AuthField
        label={t('changeEmail.newEmail')}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (mutation.isError) mutation.reset();
        }}
        invalid={failure !== null && EMAIL_FAILURES.includes(failure)}
        autoFocus
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        maxLength={100}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordField
        label={t('changeEmail.password')}
        showLabel={t('changeEmail.showPassword')}
        hideLabel={t('changeEmail.hidePassword')}
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (mutation.isError) mutation.reset();
        }}
        invalid={failure === 'wrongPassword'}
        inputRef={passwordRef}
        maxLength={100}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      {failure ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {t(`changeEmail.errors.${failure}`)}
        </Text>
      ) : null}
      <Button
        label={t('changeEmail.submit')}
        size="full"
        onPress={submit}
        disabled={mutation.isPending || mutation.isSuccess || !canSubmit}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
  });
