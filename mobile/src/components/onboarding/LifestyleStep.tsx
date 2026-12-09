import { StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { JOB_TYPES, LIMITS } from '@/api/onboarding';
import type { JobType } from '@/api/onboarding';
import { NumberScale } from '@/components/onboarding/NumberScale';
import { OptionTile } from '@/components/onboarding/OptionTile';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import { StepperRow } from '@/components/onboarding/StepperRow';
import type { StepProps } from '@/components/onboarding/stepProps';
import { Text } from '@/components/Text';
import { Card, OptionCard } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const JOB_SYMBOLS: Record<JobType, SFSymbol> = {
  Sedentary: 'person',
  Standing: 'bolt',
  Physical: 'dumbbell',
};

export function LifestyleStep({ form }: StepProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { answers, set } = form;
  const { sleepHours, stress } = answers;

  return (
    <StepBody>
      <StepGroup>
        <StepLabel label={t('onboarding.lifestyle.workLabel')} />
        <View accessibilityRole="radiogroup" style={styles.cards}>
          {JOB_TYPES.map((job) => (
            <OptionCard
              key={job}
              title={t(`onboarding.lifestyle.work.${job}.title`)}
              subtitle={t(`onboarding.lifestyle.work.${job}.hint`)}
              leading={<OptionTile symbol={JOB_SYMBOLS[job]} tone="training" />}
              selected={answers.jobType === job}
              onPress={() => set('jobType', job)}
            />
          ))}
        </View>
      </StepGroup>
      <Card>
        <StepperRow
          label={t('onboarding.lifestyle.sleep')}
          display={String(sleepHours)}
          unit={t('onboarding.lifestyle.sleepUnit')}
          canDecrease={sleepHours > LIMITS.sleepHours.min}
          canIncrease={sleepHours < LIMITS.sleepHours.max}
          onDecrease={() => set('sleepHours', sleepHours - 1)}
          onIncrease={() => set('sleepHours', sleepHours + 1)}
        />
        <View style={styles.stress}>
          <View style={styles.stressHead}>
            <Text variant="mixCardTitle" style={styles.stressLabel}>
              {t('onboarding.lifestyle.stress')}
            </Text>
            {stress === null ? null : (
              <Text variant="mixSectionLabel" color="mu">
                {t(`onboarding.lifestyle.stressWords.${stress}`)}
              </Text>
            )}
          </View>
          <NumberScale
            min={LIMITS.stress.min}
            max={LIMITS.stress.max}
            value={stress}
            onChange={(value) => set('stress', value)}
            accessibilityLabel={t('onboarding.lifestyle.stress')}
            low={t(`onboarding.lifestyle.stressWords.${LIMITS.stress.min}`)}
            high={t(`onboarding.lifestyle.stressWords.${LIMITS.stress.max}`)}
          />
        </View>
      </Card>
    </StepBody>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    cards: {
      gap: theme.spacing.xs,
    },
    stress: {
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.lg,
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    stressHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    stressLabel: {
      flex: 1,
    },
  });
