import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { CoachTag, coachArea, coachCaption } from '@/components/questionnaire/CoachTag';
import { useFill } from '@/components/questionnaire/FillContext';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { QuestionField } from '@/components/questionnaire/QuestionField';
import { EMPTY_DRAFT, stepBlocked } from '@/components/questionnaire/fillModel';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** One step of the form: a section's questions, or a single question when the form has no sections. */
export default function QuestionnaireStepScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const fill = useFill();
  const params = useLocalSearchParams<{ step?: string; edit?: string }>();
  const number = Number.parseInt(params.step ?? '', 10);
  const step = fill.steps[number - 1];
  const editing = params.edit === '1';

  if (!step) {
    return <Redirect href={{ pathname: '/questionnaire/[linkPublicId]', params: { linkPublicId: fill.linkPublicId } }} />;
  }

  const total = fill.steps.length;
  const last = number === total;
  const single = step.type === 'single';
  const name = fill.coachFirstName || fill.coachName || t('questionnaireFill.coachFallback');
  // The header names the section when it has a title, otherwise the form itself, never a question.
  const sectionTitle = single ? undefined : step.title?.trim();
  const title = sectionTitle || fill.title || t('questionnaireFill.intro.allQuestions');
  const description = single ? null : step.description;
  const blocked = stepBlocked(step, fill.drafts);

  const next = () => {
    if (editing) {
      router.back();
    } else if (last) {
      router.push({ pathname: '/questionnaire/[linkPublicId]/review', params: { linkPublicId: fill.linkPublicId } });
    } else {
      router.push({
        pathname: '/questionnaire/[linkPublicId]/step/[step]',
        params: { linkPublicId: fill.linkPublicId, step: String(number + 1) },
      });
    }
  };

  return (
    <FlowFrame
      header={{
        onClose: fill.requestClose,
        title,
        counter: {
          current: number,
          total,
          accessibilityLabel: t('questionnaireFill.stepOf', { step: number, total }),
        },
        segments: { total, filled: number, label: t('questionnaireFill.stepOf', { step: number, total }) },
      }}
      footerRow={!editing}
      footer={
        editing ? (
          <Button size="full" label={t('questionnaireFill.backToReview')} onPress={next} disabled={blocked} />
        ) : (
          <>
            <Button size="full" variant="soft" label={t('questionnaireFill.back')} onPress={() => router.back()} style={styles.back} />
            <Button
              size="full"
              label={t('questionnaireFill.next')}
              onPress={next}
              disabled={blocked}
              style={styles.next}
            />
          </>
        )
      }
    >
      <View style={styles.heading}>
        <CoachTag name={fill.coachName} area={coachArea(fill.coachRole)} caption={coachCaption(t, name, fill.coachRole)} />
        {description ? (
          <Text variant="mixBody" color="mu">
            {description}
          </Text>
        ) : null}
      </View>
      <View style={styles.questions}>
        {step.questions.map((question) => (
          <QuestionField
            key={question.id}
            question={question}
            draft={fill.drafts[question.id] ?? EMPTY_DRAFT}
            onChange={(patch) => fill.setDraft(question.id, patch)}
            showLabel
          />
        ))}
      </View>
    </FlowFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    heading: {
      gap: theme.spacing.md,
    },
    questions: {
      gap: theme.spacing.xxl,
    },
    back: {
      flex: 1,
    },
    next: {
      flex: 2,
    },
  });
