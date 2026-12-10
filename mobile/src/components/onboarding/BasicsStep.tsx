import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BODY_TYPES, LIMITS, SEXES } from '@/api/onboarding';
import { SegmentPick } from '@/components/onboarding/SegmentPick';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import { StepperRow } from '@/components/onboarding/StepperRow';
import type { StepProps } from '@/components/onboarding/stepProps';
import { Card, OptionCard } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const WEIGHT_STEP = 0.5;

/** Keeps a stepped weight free of floating-point noise. */
const roundWeight = (value: number): number => Math.round(value * 10) / 10;

export function BasicsStep({ form }: StepProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  // Locale decimal separator, one fraction digit kept: "70,0" in cs/de, "70.0" in en.
  const formatWeight = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format;
  const { answers, set } = form;
  const { age, heightCm, weightKg, targetWeightKg } = answers;

  const stepWeight = (direction: 1 | -1) => {
    // The first tap only shows the current weight as the starting point.
    const base = targetWeightKg ?? weightKg;
    const next = targetWeightKg === null ? base : roundWeight(base + direction * WEIGHT_STEP);
    set('targetWeightKg', Math.min(LIMITS.weightKg.max, Math.max(LIMITS.weightKg.min, next)));
  };

  return (
    <StepBody>
      <StepGroup>
        <StepLabel label={t('onboarding.basics.sexLabel')} />
        <SegmentPick
          options={SEXES.map((value) => ({ value, label: t(`onboarding.basics.sex.${value}`) }))}
          value={answers.sex}
          onChange={(value) => set('sex', value)}
        />
      </StepGroup>
      <Card>
        <StepperRow
          label={t('onboarding.basics.age')}
          display={String(age)}
          unit={t('onboarding.basics.ageUnit')}
          canDecrease={age > LIMITS.age.min}
          canIncrease={age < LIMITS.age.max}
          onDecrease={() => set('age', age - 1)}
          onIncrease={() => set('age', age + 1)}
        />
        <StepperRow
          divider
          label={t('onboarding.basics.height')}
          display={String(heightCm)}
          unit={t('onboarding.basics.heightUnit')}
          canDecrease={heightCm > LIMITS.heightCm.min}
          canIncrease={heightCm < LIMITS.heightCm.max}
          onDecrease={() => set('heightCm', heightCm - 1)}
          onIncrease={() => set('heightCm', heightCm + 1)}
        />
        <StepperRow
          divider
          label={t('onboarding.basics.weight')}
          display={formatWeight(weightKg)}
          unit={t('onboarding.basics.weightUnit')}
          canDecrease={weightKg > LIMITS.weightKg.min}
          canIncrease={weightKg < LIMITS.weightKg.max}
          onDecrease={() => set('weightKg', roundWeight(weightKg - WEIGHT_STEP))}
          onIncrease={() => set('weightKg', roundWeight(weightKg + WEIGHT_STEP))}
        />
        <StepperRow
          divider
          optional
          label={t('onboarding.basics.targetWeight')}
          display={targetWeightKg === null ? null : formatWeight(targetWeightKg)}
          unit={t('onboarding.basics.weightUnit')}
          canDecrease={targetWeightKg === null || targetWeightKg > LIMITS.weightKg.min}
          canIncrease={targetWeightKg === null || targetWeightKg < LIMITS.weightKg.max}
          onDecrease={() => stepWeight(-1)}
          onIncrease={() => stepWeight(1)}
        />
      </Card>
      <StepGroup>
        <StepLabel label={t('onboarding.basics.bodyTypeLabel')} />
        <View accessibilityRole="radiogroup" style={styles.bodyTypes}>
          {BODY_TYPES.map((value) => (
            <OptionCard
              key={value}
              title={t(`onboarding.basics.bodyType.${value}.title`)}
              subtitle={t(`onboarding.basics.bodyType.${value}.hint`)}
              selected={answers.bodyType === value}
              onPress={() => set('bodyType', value)}
            />
          ))}
        </View>
      </StepGroup>
    </StepBody>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    bodyTypes: {
      gap: theme.spacing.xs,
    },
  });
