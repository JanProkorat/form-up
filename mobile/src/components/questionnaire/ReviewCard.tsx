import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { ReviewValue } from '@/components/questionnaire/ReviewValue';
import { EMPTY_DRAFT, answerState, stepBlocked } from '@/components/questionnaire/fillModel';
import type { Drafts, FillQuestion, FillStep } from '@/components/questionnaire/fillModel';
import { Card, StepDot } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ReviewCardProps = {
  step: FillStep;
  drafts: Drafts;
  onEdit: () => void;
};

/** One section of the review: its answers and an Edit link that jumps back to that section. */
export function ReviewCard({ step, drafts, onEdit }: ReviewCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const single = step.type === 'single';
  const title = single ? (step.questions[0]?.label ?? '') : (step.title ?? t('questionnaireFill.unnamedSection'));

  return (
    <Card padded style={styles.card}>
      <View style={styles.header}>
        <StepDot state={stepBlocked(step, drafts) ? 'todo' : 'done'} size={theme.sizes.mixStatusDot - theme.spacing.xxs} />
        <Text variant="mixRowTitle" style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('questionnaireFill.editSection', { section: title })}
          hitSlop={theme.spacing.xs}
          onPress={onEdit}
          style={styles.edit}
        >
          <Text variant="mixButtonSmall" style={styles.link}>
            {t('questionnaireFill.edit')}
          </Text>
        </Pressable>
      </View>
      {step.questions.map((question) => (
        <View key={question.id} style={styles.row}>
          {single ? null : (
            <Text variant="mixSub" color="mu">
              {question.label}
            </Text>
          )}
          <Answer question={question} drafts={drafts} />
        </View>
      ))}
    </Card>
  );
}

function Answer({ question, drafts }: { question: FillQuestion; drafts: Drafts }) {
  const { t } = useTranslation();
  const draft = drafts[question.id] ?? EMPTY_DRAFT;
  const state = answerState(question, draft);

  if (state === 'invalid' || (state === 'empty' && question.required)) {
    return (
      <Text variant="mixBodyStrong" color="redI" accessibilityRole="alert">
        {t('questionnaireFill.missing')}
      </Text>
    );
  }
  return <ReviewValue question={question} draft={draft} />;
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.md,
      borderRadius: theme.radii.mixHero,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingBottom: theme.spacing.xs,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    edit: {
      minHeight: theme.sizes.mixButtonSmall,
      justifyContent: 'center',
    },
    link: {
      textDecorationLine: 'underline',
    },
    row: {
      gap: theme.spacing.xxs,
      paddingVertical: theme.spacing.tight,
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
  });
