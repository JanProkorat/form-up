import { StyleSheet } from 'react-native';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { coachLabel } from '@/components/photoRequest/format';
import { useBackToToday, usePhotoRequest, useRequestCoach, useRequestId } from '@/components/photoRequest/hooks';
import { closedRoute, readPositiveInt } from '@/components/photoRequest/model';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { FlowHero } from '@/components/questionnaire/FlowHero';
import { SentSummary } from '@/components/questionnaire/SentSummary';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Sent: confirmation after a one-time request's photos went through. */
export default function PhotoRequestSentScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const id = useRequestId();
  const backToToday = useBackToToday();
  const params = useLocalSearchParams<{ count?: string | string[]; at?: string | string[] }>();
  const coach = useRequestCoach(usePhotoRequest(id).data);

  const count = readPositiveInt(params.count);
  const at = readPositiveInt(params.at);
  // Opened without a send (a stale link): the request's own state explains where it stands.
  if (count === null || at === null) return <Redirect href={closedRoute(id)} />;

  const name = coachLabel(t, coach);
  const time = new Date(at).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' });

  return (
    <FlowFrame
      header={{ onClose: backToToday, title: t('photoRequest.sent.title', { name }) }}
      contentStyle={styles.content}
      footer={<Button size="full" label={t('photoRequest.actions.backToToday')} onPress={backToToday} />}
    >
      <Stack.Screen options={{ gestureEnabled: false }} />
      <FlowHero
        tone="done"
        symbol="checkmark"
        body={t('photoRequest.sent.body', { name })}
      />
      <SentSummary
        symbol="photo.badge.plus"
        tone="neutral"
        title={t('photoRequest.sent.cardTitle')}
        meta={t('photoRequest.sent.cardMeta', { count, time })}
        action={{ label: t('photoRequest.sent.view'), onPress: () => router.push('/profile/photos') }}
      />
    </FlowFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      gap: theme.spacing.huge,
    },
  });
