import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { CoachTag, coachArea, coachCaption } from '@/components/questionnaire/CoachTag';
import { useFill } from '@/components/questionnaire/FillContext';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { Button, Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Intro: who is asking, what the sections are, and Start. */
export default function QuestionnaireIntroScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const fill = useFill();
  const name = fill.coachFirstName || t('questionnaireFill.coachFallback');
  const sectioned = fill.steps.some((step) => step.type === 'section');
  const total = fill.steps.reduce((count, step) => count + step.questions.length, 0);

  const start = () => {
    if (fill.steps.length === 0) {
      router.push({ pathname: '/questionnaire/[linkPublicId]/review', params: { linkPublicId: fill.linkPublicId } });
      return;
    }
    router.push({
      pathname: '/questionnaire/[linkPublicId]/step/[step]',
      params: { linkPublicId: fill.linkPublicId, step: '1' },
    });
  };

  return (
    <FlowFrame
      header={{ onClose: fill.requestClose, title: fill.title || t('questionnaireFill.intro.title', { name }) }}
      ghost={total > 0 ? total : undefined}
      ghostTone="red"
      footer={<Button size="full" label={t('questionnaireFill.start')} onPress={start} />}
    >
      <View style={styles.heading}>
        <CoachTag
          name={fill.coachName}
          area={coachArea(fill.coachRole)}
          caption={coachCaption(t, fill.coachFirstName || fill.coachName || name, fill.coachRole)}
        />
        <Text variant="mixCardTitle">{t('questionnaireFill.intro.title', { name })}</Text>
        <Text variant="mixBody" color="mu">
          {fill.description ?? t('questionnaireFill.intro.subtitle', { name })}
        </Text>
      </View>
      {total > 0 ? (
        <Card padded style={styles.card}>
          {sectioned ? (
            fill.steps.map((step, index) => (
              <IntroRow
                key={step.key}
                index={index + 1}
                title={step.title ?? t('questionnaireFill.unnamedSection')}
                count={step.questions.length}
                first={index === 0}
              />
            ))
          ) : (
            <IntroRow index={1} title={t('questionnaireFill.intro.allQuestions')} count={total} first />
          )}
        </Card>
      ) : null}
    </FlowFrame>
  );
}

type IntroRowProps = { index: number; title: string; count: number; first: boolean };

function IntroRow({ index, title, count, first }: IntroRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={[styles.row, !first && styles.rowDivider]}>
      <View style={styles.badge}>
        <Text variant="mixStep" color="rI">
          {String(index)}
        </Text>
      </View>
      <Text variant="mixRowTitle" style={styles.rowTitle} numberOfLines={2}>
        {title}
      </Text>
      <Text variant="mixSectionLabel" color="mu">
        {t('questionnaireFill.intro.questionCount', { count })}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    heading: {
      gap: theme.spacing.md,
    },
    card: {
      paddingVertical: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      paddingVertical: theme.spacing.lg,
    },
    rowDivider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    badge: {
      width: theme.sizes.mixStatusDot + theme.spacing.xxs,
      height: theme.sizes.mixStatusDot + theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.rT,
    },
    rowTitle: {
      flex: 1,
      minWidth: 0,
    },
  });
