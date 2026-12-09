import { useEffect } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useFill } from '@/components/questionnaire/FillContext';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { ReviewCard } from '@/components/questionnaire/ReviewCard';
import { countAnswered } from '@/components/questionnaire/fillModel';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Review: every answer by section, an Edit button per section, and Send. */
export default function QuestionnaireReviewScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const fill = useFill();
  const { failure, leave } = fill;
  const name = fill.coachFirstName || t('questionnaireFill.coachFallback');
  const questionCount = fill.steps.reduce((count, step) => count + step.questions.length, 0);
  const answered = countAnswered(fill.steps, fill.drafts);
  const sections = fill.steps.some((step) => step.type === 'section');

  // The form is gone or already sent: say so, then leave. Answers cannot be kept in either case.
  useEffect(() => {
    if (failure !== 'unavailable' && failure !== 'alreadySent') return;
    Alert.alert(
      t(`questionnaireFill.errors.${failure}.title`),
      t(`questionnaireFill.errors.${failure}.body`),
      [{ text: t('questionnaireFill.errors.ok'), onPress: leave }],
      { cancelable: false },
    );
  }, [failure, leave, t]);

  const send = () => {
    fill.send(() =>
      router.replace({ pathname: '/questionnaire/[linkPublicId]/sent', params: { linkPublicId: fill.linkPublicId } }),
    );
  };

  const inlineError =
    failure && failure !== 'unavailable' && failure !== 'alreadySent'
      ? t(`questionnaireFill.errors.${failure}`)
      : fill.blocked
        ? t('questionnaireFill.errors.requiredMissing')
        : null;

  return (
    <FlowFrame
      header={{
        onBack: () => router.back(),
        onClose: fill.requestClose,
        title: t('questionnaireFill.review.progress'),
        ...(fill.steps.length > 0 && {
          segments: {
            total: fill.steps.length,
            filled: fill.steps.length,
            label: t('questionnaireFill.review.progress'),
          },
        }),
      }}
      footer={
        <>
          {inlineError ? (
            <Text variant="mixSub" color="redI" accessibilityRole="alert" style={styles.note}>
              {inlineError}
            </Text>
          ) : (
            <Text variant="mixSub" color="mu" style={styles.note}>
              {t('questionnaireFill.review.note', { name })}
            </Text>
          )}
          <Button
            size="full"
            label={fill.sending ? t('questionnaireFill.sending') : t('questionnaireFill.send', { name })}
            onPress={send}
            disabled={fill.blocked || fill.sending}
            icon={
              fill.sending ? undefined : (
                <SymbolView name="paperplane" weight="semibold" tintColor={theme.colors.onAct} size={theme.sizes.rowGlyph} />
              )
            }
          />
        </>
      }
    >
      <View style={styles.heading}>
        <Text variant="mixH1" accessibilityRole="header">
          {t('questionnaireFill.review.title')}
        </Text>
        <Text variant="mixBody" color="mu">
          <Text variant="mixBodyStrong" color="done">
            {t('questionnaireFill.review.answered', { answered, total: questionCount })}
          </Text>{' '}
          {t('questionnaireFill.review.subtitle')}
        </Text>
      </View>
      <View style={styles.cards}>
        {sections ? (
          fill.steps.map((step, index) => (
            <ReviewCard
              key={step.key}
              step={step}
              drafts={fill.drafts}
              onEdit={() =>
                router.push({
                  pathname: '/questionnaire/[linkPublicId]/step/[step]',
                  params: { linkPublicId: fill.linkPublicId, step: String(index + 1), edit: '1' },
                })
              }
            />
          ))
        ) : (
          // A form without sections is one card titled with the form; Edit starts again from the first question.
          <ReviewCard
            step={{
              key: 'all',
              type: 'section',
              title: fill.title || t('questionnaireFill.intro.allQuestions'),
              description: null,
              questions: fill.steps.flatMap((step) => step.questions),
            }}
            drafts={fill.drafts}
            onEdit={() =>
              router.push({
                pathname: '/questionnaire/[linkPublicId]/step/[step]',
                params: { linkPublicId: fill.linkPublicId, step: '1' },
              })
            }
          />
        )}
      </View>
    </FlowFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    heading: {
      gap: theme.spacing.snug,
    },
    cards: {
      gap: theme.spacing.md,
    },
    note: {
      textAlign: 'center',
    },
  });
