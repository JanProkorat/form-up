import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { firstName } from '@/api/collaborations';
import { PROFILE_QUERY_KEY } from '@/api/profile';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { OptionSheet } from '@/components/settings/OptionSheet';
import type { SheetOption } from '@/components/settings/OptionSheet';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { ShareHistorySheet } from '@/components/settings/ShareHistorySheet';
import { Text } from '@/components/Text';
import { Button, Card, Dialog, SectionLabel } from '@/components/ui';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useDeleteAccount } from '@/hooks/useDeleteAccount';
import { useNotificationPreferences } from '@/hooks/useNotificationPreferences';
import { useProfile } from '@/hooks/useProfile';
import { APPEARANCES, SUPPORTED_LANGUAGES, isLanguage, usePreferencesStore } from '@/stores/preferences';
import type { AppearancePreference, Language } from '@/stores/preferences';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type OpenSheet = 'language' | 'appearance' | 'shareHistory' | null;

/** Account, preferences, message notifications, privacy, sign-out and account deletion. */
export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const notifications = useNotificationPreferences();
  const deletion = useDeleteAccount();
  const appearance = usePreferencesStore((state) => state.appearance);
  const setAppearance = usePreferencesStore((state) => state.setAppearance);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const collaborations = useCollaborations();
  const activeCollaborations = collaborations.data ?? [];
  const hasCollaborations = activeCollaborations.length > 0;
  const collaborationsLoading = collaborations.isPending;
  const sharedWith =
    activeCollaborations
      .filter((collaboration) => collaboration.sharesHistory === true)
      .map((collaboration) => firstName(collaboration.professionalName))
      .filter((name) => name !== '')
      .join(', ') || t('settings.privacy.none');

  const language: Language = isLanguage(i18n.language) ? i18n.language : 'cs';
  const languageOptions: SheetOption<Language>[] = SUPPORTED_LANGUAGES.map((value) => ({
    value,
    label: t(`settings.language.${value}`),
  }));
  const appearanceOptions: SheetOption<AppearancePreference>[] = APPEARANCES.map((value) => ({
    value,
    label: t(`settings.appearance.${value}`),
  }));

  const chooseLanguage = (value: Language) => {
    setSheet(null);
    if (value === language) return;
    setLanguage(value);
    void i18n.changeLanguage(value);
    // The next request carries the new Accept-Language, which is how the server records it.
    void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
  };

  const chooseAppearance = (value: AppearancePreference) => {
    setSheet(null);
    setAppearance(value);
  };

  const askDelete = () => {
    deletion.reset();
    setConfirmingDelete(true);
  };

  const confirmDelete = () => {
    setConfirmingDelete(false);
    deletion.submit();
  };

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader title={t('settings.title')} backLabel={t('settings.back')} onBack={() => router.back()} />

      <View style={styles.section}>
        <SectionLabel>{t('settings.account.title')}</SectionLabel>
        <Card>
          <SettingsRow icon="envelope" label={t('settings.account.email')} value={profile?.email ?? ''} />
          {profile?.hasPassword ? (
            <SettingsRow
              divider
              icon="lock"
              label={t('settings.account.password')}
              onPress={() => router.push('/profile/change-password')}
            />
          ) : null}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t('settings.preferences.title')}</SectionLabel>
        <Card>
          <SettingsRow
            icon="flag"
            label={t('settings.preferences.language')}
            value={t(`settings.language.${language}`)}
            onPress={() => setSheet('language')}
          />
          <SettingsRow
            divider
            icon="star"
            label={t('settings.preferences.appearance')}
            value={t(`settings.appearance.${appearance}`)}
            onPress={() => setSheet('appearance')}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t('settings.notifications.title')}</SectionLabel>
        <Card>
          <SettingsRow
            icon="bell"
            label={t('settings.notifications.messages')}
            trailing={
              notifications.isPending ? (
                <ActivityIndicator color={theme.colors.mu} />
              ) : (
                <Switch
                  accessibilityLabel={t('settings.notifications.messages')}
                  value={notifications.messagesEnabled}
                  disabled={notifications.isError || notifications.isSaving}
                  onValueChange={notifications.setMessagesEnabled}
                  trackColor={{ false: theme.colors.soft, true: theme.colors.act }}
                />
              )
            }
          />
        </Card>
        {notifications.isError ? (
          <Text
            variant="mixSub"
            color="redI"
            accessibilityRole="alert"
            onPress={() => void notifications.refetch()}
          >
            {t('settings.notifications.loadError')}
          </Text>
        ) : null}
        {notifications.saveFailed ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {t('settings.notifications.saveError')}
          </Text>
        ) : null}
      </View>

      {hasCollaborations ? (
        <View style={styles.section}>
          <SectionLabel>{t('settings.privacy.title')}</SectionLabel>
          <Card>
            <SettingsRow
              icon="square.and.arrow.up"
              label={t('settings.privacy.historyShared')}
              subtitle={sharedWith}
              onPress={() => setSheet('shareHistory')}
            />
          </Card>
        </View>
      ) : null}
      {collaborationsLoading ? (
        <View style={styles.section}>
          <SectionLabel>{t('settings.privacy.title')}</SectionLabel>
          <Card>
            <SettingsRow
              icon="square.and.arrow.up"
              label={t('settings.privacy.historyShared')}
              trailing={<ActivityIndicator color={theme.colors.mu} />}
            />
          </Card>
        </View>
      ) : null}
      {collaborations.isError && !collaborations.data ? (
        <View style={styles.section}>
          <SectionLabel>{t('settings.privacy.title')}</SectionLabel>
          <Text
            variant="mixSub"
            color="redI"
            accessibilityRole="alert"
            onPress={() => void collaborations.refetch()}
          >
            {t('settings.privacy.loadError')}
          </Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Card>
          <SettingsRow
            icon="rectangle.portrait.and.arrow.right"
            label={t('settings.logout')}
            destructive
            onPress={() => void useAuthStore.getState().logout()}
          />
          <SettingsRow
            divider
            icon="trash"
            label={t('settings.delete.row')}
            destructive
            onPress={deletion.isPending ? undefined : askDelete}
          />
        </Card>
        {deletion.failed ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {t('settings.delete.error')}
          </Text>
        ) : null}
      </View>

      <ShareHistorySheet
        visible={sheet === 'shareHistory'}
        collaborations={activeCollaborations}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'language'}
        title={t('settings.preferences.language')}
        options={languageOptions}
        selected={language}
        onSelect={chooseLanguage}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'appearance'}
        title={t('settings.preferences.appearance')}
        options={appearanceOptions}
        selected={appearance}
        onSelect={chooseAppearance}
        onClose={() => setSheet(null)}
      />
      <Dialog
        visible={confirmingDelete}
        title={t('settings.delete.title')}
        message={t('settings.delete.message')}
        onClose={() => setConfirmingDelete(false)}
      >
        <View style={styles.dialogActions}>
          <Button
            variant="soft"
            label={t('settings.delete.cancel')}
            onPress={() => setConfirmingDelete(false)}
            style={styles.dialogButton}
          />
          <Button
            variant="destructive"
            label={t('settings.delete.confirm')}
            onPress={confirmDelete}
            style={[styles.dialogButton, styles.destructiveFill]}
          />
        </View>
      </Dialog>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.xl,
    },
    section: {
      gap: theme.spacing.snug,
    },
    dialogActions: {
      flexDirection: 'row',
      gap: theme.spacing.md,
    },
    dialogButton: {
      flex: 1,
    },
    destructiveFill: {
      backgroundColor: theme.colors.soft,
    },
  });
