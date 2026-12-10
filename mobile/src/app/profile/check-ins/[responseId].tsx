import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { GetClientResponseByIdAnswer } from '@/api/generated';
import { getErrorStatus } from '@/api/errors';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { useCheckInAnswers } from '@/hooks/useCheckInAnswers';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The text an answer shows: free text, a number, or the items of a structured (JSON) answer. */
function answerText(answer: GetClientResponseByIdAnswer, language: string): string {
  if (answer.valueText) return answer.valueText;
  if (answer.valueNumber !== undefined && answer.valueNumber !== null) {
    return new Intl.NumberFormat(language).format(answer.valueNumber);
  }
  if (answer.valueJson) {
    try {
      const parsed: unknown = JSON.parse(answer.valueJson);
      if (Array.isArray(parsed)) return parsed.map(String).join(', ');
      if (typeof parsed === 'string' || typeof parsed === 'number' || typeof parsed === 'boolean') {
        return String(parsed);
      }
    } catch {
      return '';
    }
  }
  return '';
}

/** One submitted check-in: the questions with the client's answers (board CheckInAnswers). */
export default function CheckInAnswersScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{ responseId?: string }>();
  const responseId = typeof params.responseId === 'string' ? params.responseId : '';
  const valid = UUID_PATTERN.test(responseId);
  const query = useCheckInAnswers(responseId, valid);

  useEffect(() => {
    if (!valid) router.replace('/profile/check-ins');
  }, [valid, router]);

  const notFound = valid && query.isError && getErrorStatus(query.error) === 404;
  const data = query.data;
  const submitted = data?.submittedAt ? new Date(data.submittedAt) : null;
  const submittedLabel =
    submitted && !Number.isNaN(submitted.getTime())
      ? new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(submitted)
      : null;

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader
        title={data?.questionnaireTitle || t('mixProfile.answers.title')}
        backLabel={t('onboarding.back')}
        onBack={() => router.back()}
      />

      {!valid || query.isPending ? (
        <View style={styles.state}>
          <ActivityIndicator color={theme.colors.mu} />
        </View>
      ) : notFound || !data ? (
        <View style={styles.state}>
          <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
            {notFound ? t('mixProfile.answers.notFound.title') : t('mixProfile.answers.error.title')}
          </Text>
          <Text variant="mixBody" color="mu" style={styles.centered}>
            {notFound ? t('mixProfile.answers.notFound.body') : t('mixProfile.answers.error.body')}
          </Text>
          {notFound ? (
            <Button label={t('journey.summary.notFound.back')} onPress={() => router.back()} />
          ) : (
            <Button label={t('journey.error.retry')} variant="soft" onPress={() => void query.refetch()} />
          )}
        </View>
      ) : (
        <>
          {submittedLabel ? (
            <Text variant="mixSub" color="mu" style={styles.submitted}>
              {t('mixProfile.answers.submitted', { date: submittedLabel })}
            </Text>
          ) : null}
          {(data.answers ?? []).length === 0 ? (
            <Text variant="mixBody" color="mu" style={styles.centered}>
              {t('mixProfile.answers.noAnswers')}
            </Text>
          ) : (
          <Card padded>
            {(data.answers ?? []).map((answer, index) => {
              const text = answerText(answer, i18n.language) || t('mixProfile.answers.noAnswer');
              return (
                <View
                  key={`${index}-${answer.label ?? ''}`}
                  accessible
                  accessibilityLabel={`${answer.label ?? ''}, ${text}`}
                  style={[styles.qa, index > 0 && styles.divider]}
                >
                  <Text variant="mixSub" color="mu">
                    {answer.label}
                  </Text>
                  <Text variant="mixBody">{text}</Text>
                </View>
              );
            })}
          </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    state: {
      alignItems: 'center',
      gap: theme.spacing.lg,
      paddingVertical: theme.spacing.huge,
    },
    centered: {
      textAlign: 'center',
    },
    submitted: {
      paddingHorizontal: theme.spacing.xxs,
    },
    qa: {
      gap: theme.spacing.xxs,
      paddingVertical: theme.spacing.md,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
  });
