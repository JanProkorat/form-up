import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { login } from '@/api/auth';
import { ROLE_CLIENT, ROLE_NUTRITIONIST, ROLE_TRAINER } from '@/api/profile';
import { AutoLoginError, classifyRegisterError, register } from '@/api/register';
import type { RegisterField, RegisterInput } from '@/api/register';
import { AuthField } from '@/components/AuthField';
import { MixHeader } from '@/components/MixHeader';
import { Checkbox } from '@/components/Checkbox';
import { PasswordField } from '@/components/PasswordField';
import { PasswordRules, passwordMeetsRules } from '@/components/PasswordRules';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

type RoleTone = 'brand' | 'training' | 'nutrition';

const ROLE_OPTIONS: {
  role: string;
  key: 'client' | 'trainer' | 'nutritionist';
  symbol: SFSymbol;
  tone: RoleTone;
}[] = [
  { role: ROLE_CLIENT, key: 'client', symbol: 'person', tone: 'brand' },
  {
    role: ROLE_TRAINER,
    key: 'trainer',
    symbol: 'figure.strengthtraining.traditional',
    tone: 'training',
  },
  { role: ROLE_NUTRITIONIST, key: 'nutritionist', symbol: 'leaf', tone: 'nutrition' },
];

/** Client is exclusive; Trainer and Nutritionist combine, and at least one role stays picked. */
function toggleRole(current: string[], role: string): string[] {
  if (role === ROLE_CLIENT) return [ROLE_CLIENT];
  const coaches = current.filter((picked) => picked !== ROLE_CLIENT);
  const next = coaches.includes(role) ? coaches.filter((picked) => picked !== role) : [...coaches, role];
  return next.length > 0 ? next : coaches;
}

type RolePickProps = {
  title: string;
  hint: string;
  symbol: SFSymbol;
  tone: RoleTone;
  selected: boolean;
  onPress: () => void;
};

/** One selectable account type (board `.role`): tinted icon, title and hint, a done badge when picked. */
function RolePick({ title, hint, symbol, tone, selected, onPress }: RolePickProps) {
  const theme = useTheme();
  const styles = makeRoleStyles(theme);
  const { colors } = theme;
  const look = {
    brand: { tile: colors.rT, glyph: colors.rI },
    training: { tile: colors.oT, glyph: colors.oI },
    nutrition: { tile: colors.gT, glyph: colors.gI },
  }[tone];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.card, selected && styles.cardSelected]}
    >
      <View style={[styles.tile, { backgroundColor: look.tile }]}>
        <SymbolView name={symbol} weight="medium" tintColor={look.glyph} size={theme.sizes.mixIconTileGlyph} />
      </View>
      <View>
        <Text variant="mixCardTitle" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="mixSub" color="mu">
          {hint}
        </Text>
      </View>
      {selected ? (
        <View style={styles.badge}>
          <SymbolView name="checkmark" weight="bold" tintColor={colors.onAccent} size={theme.sizes.checkGlyph} />
        </View>
      ) : null}
    </Pressable>
  );
}

export default function RegisterScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const lastNameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const [roles, setRoles] = useState<string[]>([ROLE_CLIENT]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gdprConsent, setGdprConsent] = useState(false);
  const [healthConsent, setHealthConsent] = useState(false);

  const isClient = roles.includes(ROLE_CLIENT);

  const mutation = useMutation({
    mutationFn: async (input: RegisterInput) => {
      await register(input);
      // The account now exists: a failure from here on must never re-submit the registration.
      try {
        const tokens = await login(input.email, input.password);
        await useAuthStore.getState().login(tokens.accessToken, tokens.refreshToken);
      } catch (cause) {
        throw new AutoLoginError(cause);
      }
    },
    onError: (error, input) => {
      if (error instanceof AutoLoginError) {
        router.replace({ pathname: '/login', params: { email: input.email, registered: '1' } });
      }
    },
  });

  const failure =
    mutation.isError && !(mutation.error instanceof AutoLoginError)
      ? classifyRegisterError(mutation.error)
      : null;

  const clear = () => {
    if (mutation.isError) mutation.reset();
  };

  const address = email.trim();
  const canSubmit =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    EMAIL_PATTERN.test(address) &&
    passwordMeetsRules(password) &&
    gdprConsent &&
    (!isClient || healthConsent);

  const submit = () => {
    if (mutation.isPending || mutation.isSuccess || !canSubmit) return;
    mutation.mutate({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: address,
      password,
      roles,
      gdprConsent,
      healthDataConsent: isClient && healthConsent,
    });
  };

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  const fieldInvalid = (field: RegisterField): boolean =>
    (failure?.kind === 'duplicateEmail' && field === 'email') ||
    (failure?.kind === 'validation' && failure.fields.includes(field));

  const messageKey =
    failure?.kind === 'duplicateEmail' ||
    failure?.kind === 'rateLimited' ||
    failure?.kind === 'network' ||
    failure?.kind === 'generic'
      ? failure.kind
      : failure?.kind === 'validation'
        ? failure.fields.length === 0
          ? 'generic'
          : 'validation'
        : null;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen
        scroll
        gutter={theme.spacing.xl}
        topGap={theme.spacing.safeAreaGap}
        bottomInset={theme.spacing.xxxl}
        contentStyle={styles.content}
      >
        <MixHeader
          title={t('auth.register.heading')}
          backLabel={t('auth.register.back')}
          onBack={goBack}
          offlineBanner={false}
        />

        <View accessibilityRole="radiogroup" style={styles.group}>
          <Text variant="mixSubStrong" color="mu">
            {t('auth.register.roleLabel')}
          </Text>
          <View style={styles.roles}>
            {ROLE_OPTIONS.map(({ role, key, symbol, tone }) => (
              <RolePick
                key={role}
                title={t(`auth.register.roles.${key}.title`)}
                hint={t(`auth.register.roles.${key}.hint`)}
                symbol={symbol}
                tone={tone}
                selected={roles.includes(role)}
                onPress={() => {
                  setRoles((current) => toggleRole(current, role));
                  clear();
                }}
              />
            ))}
          </View>
          <Text variant="mixSub" color="mu">
            {t('auth.register.coachHint')}
          </Text>
        </View>

        <View style={styles.names}>
          <View style={styles.name}>
            <AuthField
              label={t('auth.register.firstName')}
              value={firstName}
              onChangeText={(value) => {
                setFirstName(value);
                clear();
              }}
              invalid={fieldInvalid('firstName')}
              maxLength={50}
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => lastNameRef.current?.focus()}
            />
          </View>
          <View style={styles.name}>
            <AuthField
              label={t('auth.register.lastName')}
              value={lastName}
              onChangeText={(value) => {
                setLastName(value);
                clear();
              }}
              invalid={fieldInvalid('lastName')}
              inputRef={lastNameRef}
              maxLength={50}
              autoComplete="family-name"
              textContentType="familyName"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
          </View>
        </View>

        <AuthField
          label={t('auth.register.email')}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            clear();
          }}
          invalid={fieldInvalid('email')}
          inputRef={emailRef}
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

        <View style={styles.passwordGroup}>
          <PasswordField
            label={t('auth.register.password')}
            showLabel={t('auth.register.showPassword')}
            hideLabel={t('auth.register.hidePassword')}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              clear();
            }}
            invalid={fieldInvalid('password')}
            inputRef={passwordRef}
            maxLength={100}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          <PasswordRules password={password} />
        </View>

        <View style={styles.consents}>
          <Checkbox
            label={t('auth.register.gdprConsent')}
            checked={gdprConsent}
            onChange={(value) => {
              setGdprConsent(value);
              clear();
            }}
          />
          <View
            style={isClient ? undefined : styles.consentHidden}
            pointerEvents={isClient ? 'auto' : 'none'}
            accessibilityElementsHidden={!isClient}
            importantForAccessibility={isClient ? 'auto' : 'no-hide-descendants'}
          >
            <Checkbox
              label={t('auth.register.healthConsent')}
              checked={healthConsent}
              onChange={(value) => {
                setHealthConsent(value);
                clear();
              }}
            />
          </View>
        </View>

        {messageKey ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {t(`auth.register.errors.${messageKey}`)}
          </Text>
        ) : null}
        <Button
          label={t('auth.register.submit')}
          size="full"
          onPress={submit}
          disabled={mutation.isPending || mutation.isSuccess || !canSubmit}
          style={styles.submit}
        />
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
      gap: theme.spacing.lg,
    },
    group: {
      gap: theme.spacing.snug,
    },
    roles: {
      flexDirection: 'row',
      gap: theme.spacing.xs,
    },
    names: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
    passwordGroup: {
      gap: theme.spacing.snug,
    },
    consents: {
      gap: theme.spacing.sm,
    },
    consentHidden: {
      opacity: 0,
    },
    submit: {
      marginTop: theme.spacing.snug,
    },
  });

const makeRoleStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.xs,
      padding: theme.spacing.md,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    cardSelected: {
      borderColor: theme.colors.act,
    },
    tile: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: {
      position: 'absolute',
      top: theme.spacing.sm,
      right: theme.spacing.sm,
      width: theme.sizes.checkCircle,
      height: theme.sizes.checkCircle,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.done,
    },
  });
