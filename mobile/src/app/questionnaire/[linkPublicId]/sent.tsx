import { StyleSheet } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useFill } from '@/components/questionnaire/FillContext';
import { StatusHero } from '@/components/StatusHero';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { SentSummary } from '@/components/questionnaire/SentSummary';
import { useBackToToday } from '@/components/photoRequest/hooks';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Sent: confirmation after the answers went through. */
export default function QuestionnaireSentScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const fill = useFill();
  const backToToday = useBackToToday();
  const name = fill.coachFirstName || t('questionnaireFill.coachFallback');

  // Opened without a send (a stale link into the flow): start from the intro.
  if (!fill.sent) {
    return <Redirect href={{ pathname: '/questionnaire/[linkPublicId]', params: { linkPublicId: fill.linkPublicId } }} />;
  }

  const time = fill.sent.at.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' });

  return (
    <FlowFrame
      header={{ onClose: backToToday, title: t('questionnaireFill.sent.title') }}
      contentStyle={styles.content}
      footer={<Button size="full" label={t('questionnaireFill.sent.back')} onPress={backToToday} />}
    >
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StatusHero
        tone="done"
        symbol="checkmark"
        body={t('questionnaireFill.sent.body', { name })}
      />
      <SentSummary
        symbol="list.clipboard"
        tone={fill.coachRole === 'Trainer' ? 'training' : fill.coachRole === 'Nutritionist' ? 'nutrition' : 'neutral'}
        title={fill.title}
        meta={t('questionnaireFill.sent.summary', { count: fill.sent.count, time })}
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
