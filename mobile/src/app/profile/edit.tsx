import { useEffect } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useTranslation } from 'react-i18next';

import { isAnswersUnavailable } from '@/api/onboardingAnswers';
import type { EditableAnswers } from '@/api/onboardingAnswers';
import type { Profile } from '@/api/profile';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { AvatarEditor } from '@/components/profile/edit/AvatarEditor';
import { InfoGroup } from '@/components/profile/edit/InfoGroup';
import { InfoRow } from '@/components/profile/edit/InfoRow';
import { InfoSection } from '@/components/profile/edit/InfoSection';
import { PersonalCard } from '@/components/profile/edit/PersonalCard';
import { PageHeader } from '@/components/profile/PageHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useAvatarActions } from '@/hooks/useAvatarActions';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useEditProfile } from '@/hooks/useEditProfile';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { useProfile } from '@/hooks/useProfile';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Edit profile: photo, name and phone, and the sign-up answers under My info. */
export default function EditProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const profileQuery = useProfile();
  const answersQuery = useOnboardingAnswers();

  // 404 and 409 mean there are no answers to edit; that hides My info but not the rest.
  const answersMissing = showsError(answersQuery) && isAnswersUnavailable(answersQuery.error);
  const profile = profileQuery.data;

  if (profile && (answersQuery.isSuccess || answersQuery.data !== undefined || answersMissing)) {
    return <EditForm profile={profile} answers={answersQuery.data ?? null} />;
  }

  if (isOfflineEmpty(profileQuery) || isOfflineEmpty(answersQuery)) {
    return <PlanState kind="offline" onBack={() => router.back()} />;
  }

  const failed = showsError(profileQuery) || showsError(answersQuery);
  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} contentStyle={styles.fill}>
      <PageHeader
        title={t('editProfile.title')}
        backLabel={t('onboarding.back')}
        onBack={() => router.back()}
      />
      <View style={styles.state}>
        {failed ? (
          <>
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t('editProfile.error.load')}
            </Text>
            <Button
              label={t('profile.error.retry')}
              variant="soft"
              onPress={() => {
                void profileQuery.refetch();
                void answersQuery.refetch();
              }}
            />
          </>
        ) : (
          <ActivityIndicator color={theme.colors.mu} />
        )}
      </View>
    </Screen>
  );
}

function EditForm({ profile, answers }: { profile: Profile; answers: EditableAnswers | null }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const navigation = useNavigation();
  const form = useEditProfile(profile, answers);
  const avatar = useAvatarActions();
  const coachesQuery = useCollaborations();

  // Everything saved: leave. The guard below is already off by the time this effect runs.
  useEffect(() => {
    if (form.saved) router.back();
  }, [form.saved, router]);

  usePreventRemove(form.dirty && !form.saved, ({ data }) => {
    Alert.alert(t('editProfile.discard.title'), t('editProfile.discard.body'), [
      { text: t('editProfile.discard.keep'), style: 'cancel' },
      {
        text: t('editProfile.discard.discard'),
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  const coachNames = (coachesQuery.data ?? []).flatMap((coach) => {
    const first = coach.professionalName?.trim().split(/\s+/)[0];
    return first ? [first] : [];
  });
  const coachList =
    coachNames.length > 1
      ? `${coachNames.slice(0, -1).join(', ')} ${t('editProfile.and')} ${coachNames[coachNames.length - 1]}`
      : (coachNames[0] ?? '');

  const problemText = form.problem
    ? form.problem.partial
      ? t('editProfile.errors.partial')
      : t(`editProfile.errors.save.${form.problem.failure}`)
    : null;

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <PageHeader
        title={t('editProfile.title')}
        backLabel={t('onboarding.back')}
        onBack={() => router.back()}
        trailing={
          <Button
            label={t('mixProfile.save')}
            onPress={form.save}
            disabled={!form.dirty || !form.valid || form.isSaving}
          />
        }
      />
      {problemText ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {problemText}
        </Text>
      ) : null}

      <AvatarEditor
        firstName={profile.firstName}
        lastName={profile.lastName}
        avatarBlobUrl={profile.avatarBlobUrl}
        busy={avatar.isPending}
        failure={avatar.failure}
        onChange={avatar.change}
        onRemove={avatar.remove}
      />

      <PersonalCard
        personal={form.personal}
        errors={form.personalErrors}
        serverFlagged={form.serverFlagged}
        onChange={form.setPersonalField}
      />

      <InfoGroup title={t('editProfile.signIn')}>
        <InfoRow label={t('editProfile.email')} value={profile.email ?? ''} />
        <Text
          variant="mixSub"
          color="mu"
          accessibilityRole="link"
          onPress={() => router.push('/profile/settings')}
          style={styles.hint}
        >
          {t('editProfile.signInHint')}
        </Text>
      </InfoGroup>

      {form.answers ? (
        <InfoSection
          answers={form.answers}
          errors={form.answerErrors}
          serverFlagged={form.serverFlagged}
          onChange={form.setAnswer}
        />
      ) : null}

      {form.answers && coachNames.length > 0 ? (
        <Text variant="mixSub" color="mu" style={styles.note}>
          {t('editProfile.coachesNote', { count: coachNames.length, names: coachList })}
        </Text>
      ) : null}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    fill: {
      flex: 1,
    },
    content: {
      gap: theme.spacing.md,
    },
    hint: {
      paddingVertical: theme.spacing.md,
    },
    note: {
      paddingHorizontal: theme.spacing.xxs,
    },
    state: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.md,
    },
    centered: {
      textAlign: 'center',
    },
  });
